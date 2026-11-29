-- ==============================================================================
-- ZIPBI DATABASE MIGRATION - INITIAL SCHEMA & RLS POLICIES
-- Phase 1: Super Admin Administration Portal + Normal Admin Security Foundation
-- Operating City: Coimbatore, Tamil Nadu
-- ==============================================================================

-- 1. EXTENSIONS
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 2. ENUMS
DO $$ BEGIN
  CREATE TYPE public.admin_role AS ENUM ('SUPER_ADMIN', 'ADMIN');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE public.admin_status AS ENUM ('active', 'inactive', 'suspended');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE public.business_status AS ENUM ('draft', 'submitted', 'published', 'archived');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE public.food_type AS ENUM ('veg', 'non-veg', 'egg', 'vegan');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- 3. ADMINS TABLE
-- Links directly to Supabase auth.users
CREATE TABLE IF NOT EXISTS public.admins (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  role public.admin_role NOT NULL DEFAULT 'ADMIN',
  avatar_url TEXT,
  status public.admin_status NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. BUSINESSES TABLE
CREATE TABLE IF NOT EXISTS public.businesses (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  category TEXT NOT NULL, -- e.g. 'Cafe', 'Bakery', 'Bistro', 'Coffee Roastery'
  description TEXT,
  phone TEXT,
  price_level TEXT CHECK (price_level IN ('₹', '₹₹', '₹₹₹', '₹₹₹₹')) DEFAULT '₹₹',
  address TEXT NOT NULL,
  locality TEXT NOT NULL, -- e.g. 'RS Puram', 'Gandhipuram', 'Peelamedu', 'Saibaba Colony', 'Race Course'
  google_maps_url TEXT,
  latitude NUMERIC(10, 7) NOT NULL DEFAULT 11.0168, -- Coimbatore default
  longitude NUMERIC(10, 7) NOT NULL DEFAULT 76.9558,
  opening_hours JSONB NOT NULL DEFAULT '{
    "monday": {"isOpen": true, "open": "09:00", "close": "22:00"},
    "tuesday": {"isOpen": true, "open": "09:00", "close": "22:00"},
    "wednesday": {"isOpen": true, "open": "09:00", "close": "22:00"},
    "thursday": {"isOpen": true, "open": "09:00", "close": "22:00"},
    "friday": {"isOpen": true, "open": "09:00", "close": "23:00"},
    "saturday": {"isOpen": true, "open": "09:00", "close": "23:00"},
    "sunday": {"isOpen": true, "open": "10:00", "close": "22:00"}
  }'::jsonb,
  cover_photo_url TEXT,
  cover_photo_drive_id TEXT,
  status public.business_status NOT NULL DEFAULT 'draft',
  created_by UUID REFERENCES public.admins(id) ON DELETE SET NULL,
  submitted_at TIMESTAMPTZ,
  approved_by UUID REFERENCES public.admins(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  review_notes TEXT,
  is_archived BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. MENU CATEGORIES TABLE
CREATE TABLE IF NOT EXISTS public.menu_categories (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  display_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. MENU ITEMS TABLE
CREATE TABLE IF NOT EXISTS public.menu_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES public.menu_categories(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  price NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  food_type public.food_type NOT NULL DEFAULT 'veg',
  is_available BOOLEAN NOT NULL DEFAULT true,
  display_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. ACTIVITY LOGS (AUDIT TRAIL)
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  business_id UUID REFERENCES public.businesses(id) ON DELETE SET NULL,
  performed_by UUID REFERENCES public.admins(id) ON DELETE SET NULL,
  action_type TEXT NOT NULL,
  description TEXT NOT NULL,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 8. INDEXES FOR HIGH-PERFORMANCE QUERYING
CREATE INDEX IF NOT EXISTS idx_businesses_status ON public.businesses(status);
CREATE INDEX IF NOT EXISTS idx_businesses_is_archived ON public.businesses(is_archived);
CREATE INDEX IF NOT EXISTS idx_businesses_locality ON public.businesses(locality);
CREATE INDEX IF NOT EXISTS idx_businesses_created_by ON public.businesses(created_by);
CREATE INDEX IF NOT EXISTS idx_menu_categories_business ON public.menu_categories(business_id);
CREATE INDEX IF NOT EXISTS idx_menu_items_business ON public.menu_items(business_id);
CREATE INDEX IF NOT EXISTS idx_menu_items_category ON public.menu_items(category_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_business ON public.activity_logs(business_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_performed_by ON public.activity_logs(performed_by);
CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at ON public.activity_logs(created_at DESC);

-- 9. SECURITY DEFINER HELPER FUNCTIONS (PREVENT RLS RECURSION)
CREATE OR REPLACE FUNCTION public.get_current_admin_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role::TEXT FROM public.admins WHERE id = auth.uid() AND status = 'active' LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admins
    WHERE id = auth.uid() AND role = 'SUPER_ADMIN' AND status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_active_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admins
    WHERE id = auth.uid() AND status = 'active'
  );
$$;

-- 10. AUTOMATED DATABASE AUDIT TRIGGER
CREATE OR REPLACE FUNCTION public.handle_business_audit_log()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  acting_user UUID;
BEGIN
  acting_user := auth.uid();
  
  -- Insert activity log for creation
  IF (TG_OP = 'INSERT') THEN
    INSERT INTO public.activity_logs (business_id, performed_by, action_type, description, metadata)
    VALUES (
      NEW.id,
      COALESCE(acting_user, NEW.created_by),
      CASE 
        WHEN NEW.status = 'submitted' THEN 'BUSINESS_SUBMITTED'
        WHEN NEW.status = 'published' THEN 'BUSINESS_PUBLISHED'
        ELSE 'BUSINESS_CREATED'
      END,
      CASE 
        WHEN NEW.status = 'submitted' THEN 'Submitted business listing for review'
        WHEN NEW.status = 'published' THEN 'Directly created and published business listing'
        ELSE 'Created new draft business listing'
      END,
      jsonb_build_object('business_name', NEW.name, 'locality', NEW.locality, 'status', NEW.status)
    );
    RETURN NEW;
  END IF;

  -- Updates: Status transitions
  IF (TG_OP = 'UPDATE') THEN
    IF (OLD.status IS DISTINCT FROM NEW.status) THEN
      INSERT INTO public.activity_logs (business_id, performed_by, action_type, description, metadata)
      VALUES (
        NEW.id,
        acting_user,
        CASE
          WHEN NEW.status = 'published' THEN 'BUSINESS_APPROVED'
          WHEN NEW.status = 'draft' AND OLD.status = 'submitted' THEN 'CHANGES_REQUESTED'
          WHEN NEW.status = 'submitted' THEN 'BUSINESS_SUBMITTED'
          WHEN NEW.status = 'archived' THEN 'BUSINESS_ARCHIVED'
          ELSE 'STATUS_UPDATED'
        END,
        CASE
          WHEN NEW.status = 'published' THEN 'Approved and published business listing'
          WHEN NEW.status = 'draft' AND OLD.status = 'submitted' THEN COALESCE('Reopened listing for changes: ' || NEW.review_notes, 'Reopened listing for changes')
          WHEN NEW.status = 'submitted' THEN 'Submitted business listing for approval'
          WHEN NEW.status = 'archived' THEN 'Archived business listing'
          ELSE 'Updated status to ' || NEW.status
        END,
        jsonb_build_object(
          'old_status', OLD.status,
          'new_status', NEW.status,
          'review_notes', NEW.review_notes
        )
      );
    ELSIF (OLD.is_archived IS DISTINCT FROM NEW.is_archived) THEN
      INSERT INTO public.activity_logs (business_id, performed_by, action_type, description, metadata)
      VALUES (
        NEW.id,
        acting_user,
        CASE WHEN NEW.is_archived THEN 'BUSINESS_ARCHIVED' ELSE 'BUSINESS_RESTORED' END,
        CASE WHEN NEW.is_archived THEN 'Archived business listing' ELSE 'Restored business listing from archive' END,
        jsonb_build_object('is_archived', NEW.is_archived)
      );
    ELSE
      INSERT INTO public.activity_logs (business_id, performed_by, action_type, description, metadata)
      VALUES (
        NEW.id,
        acting_user,
        'BUSINESS_EDITED',
        'Updated business details for ' || NEW.name,
        jsonb_build_object('business_name', NEW.name)
      );
    END IF;
    RETURN NEW;
  END IF;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_business_audit ON public.businesses;
CREATE TRIGGER trg_business_audit
AFTER INSERT OR UPDATE ON public.businesses
FOR EACH ROW
EXECUTE FUNCTION public.handle_business_audit_log();

-- 11. ROW LEVEL SECURITY (RLS) POLICIES

ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- ADMINS TABLE POLICIES:
-- Super admin has full control
CREATE POLICY "Super Admins can manage all admins"
ON public.admins
FOR ALL
TO authenticated
USING (public.is_super_admin())
WITH CHECK (public.is_super_admin());

-- Normal admins can view active admins
CREATE POLICY "Admins can view active admin profiles"
ON public.admins
FOR SELECT
TO authenticated
USING (public.is_active_admin());

-- BUSINESSES TABLE POLICIES:
-- Public can ONLY see published and non-archived businesses
CREATE POLICY "Public directory visibility"
ON public.businesses
FOR SELECT
TO anon, authenticated
USING (status = 'published' AND is_archived = false);

-- Super admin can access and modify everything
CREATE POLICY "Super Admins have full access to businesses"
ON public.businesses
FOR ALL
TO authenticated
USING (public.is_super_admin())
WITH CHECK (public.is_super_admin());

-- Normal Admins can view published businesses or their own submissions/drafts
CREATE POLICY "Admins can view own or published businesses"
ON public.businesses
FOR SELECT
TO authenticated
USING (
  public.is_active_admin() AND (
    status = 'published' OR created_by = auth.uid()
  )
);

-- Normal Admins can create drafts or submit listings
CREATE POLICY "Admins can insert drafts or submissions"
ON public.businesses
FOR INSERT
TO authenticated
WITH CHECK (
  public.is_active_admin() AND 
  created_by = auth.uid() AND 
  status IN ('draft', 'submitted')
);

-- Normal Admins can only edit their own listings while in draft status
CREATE POLICY "Admins can update own drafts only"
ON public.businesses
FOR UPDATE
TO authenticated
USING (
  public.is_active_admin() AND 
  created_by = auth.uid() AND 
  status = 'draft' AND 
  is_archived = false
)
WITH CHECK (
  public.is_active_admin() AND 
  created_by = auth.uid() AND 
  status IN ('draft', 'submitted')
);

-- MENU CATEGORIES POLICIES
CREATE POLICY "Public can view menu categories for published businesses"
ON public.menu_categories
FOR SELECT
TO anon, authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.businesses b
    WHERE b.id = menu_categories.business_id AND b.status = 'published' AND b.is_archived = false
  )
);

CREATE POLICY "Super Admins full access to menu categories"
ON public.menu_categories
FOR ALL
TO authenticated
USING (public.is_super_admin())
WITH CHECK (public.is_super_admin());

CREATE POLICY "Admins can manage menu categories for their drafts"
ON public.menu_categories
FOR ALL
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.businesses b
    WHERE b.id = menu_categories.business_id AND b.created_by = auth.uid() AND b.status = 'draft'
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.businesses b
    WHERE b.id = menu_categories.business_id AND b.created_by = auth.uid() AND b.status = 'draft'
  )
);

-- MENU ITEMS POLICIES
CREATE POLICY "Public can view menu items for published businesses"
ON public.menu_items
FOR SELECT
TO anon, authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.businesses b
    WHERE b.id = menu_items.business_id AND b.status = 'published' AND b.is_archived = false
  )
);

CREATE POLICY "Super Admins full access to menu items"
ON public.menu_items
FOR ALL
TO authenticated
USING (public.is_super_admin())
WITH CHECK (public.is_super_admin());

CREATE POLICY "Admins can manage menu items for their drafts"
ON public.menu_items
FOR ALL
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.businesses b
    WHERE b.id = menu_items.business_id AND b.created_by = auth.uid() AND b.status = 'draft'
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.businesses b
    WHERE b.id = menu_items.business_id AND b.created_by = auth.uid() AND b.status = 'draft'
  )
);

-- ACTIVITY LOGS POLICIES
CREATE POLICY "Super Admins can view all activity logs"
ON public.activity_logs
FOR SELECT
TO authenticated
USING (public.is_super_admin());

CREATE POLICY "Admins can view their own activity logs"
ON public.activity_logs
FOR SELECT
TO authenticated
USING (
  public.is_active_admin() AND performed_by = auth.uid()
);

CREATE POLICY "Authenticated users can create activity logs"
ON public.activity_logs
FOR INSERT
TO authenticated
WITH CHECK (public.is_active_admin());
