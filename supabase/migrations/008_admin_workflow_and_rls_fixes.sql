-- ==============================================================================
-- ZIPBI DATABASE MIGRATION - ADMIN WORKFLOW, RLS POLICIES & END-TO-END SYNC
-- Migration: 008_admin_workflow_and_rls_fixes.sql
-- Operating City: Coimbatore, Tamil Nadu
-- ==============================================================================

-- 0. RECONCILE & ACTIVATE ANY EXISTING INVITATIONS WHERE AUTH USER IS ALREADY CONFIRMED
UPDATE public.admins a
SET 
  id = u.id,
  status = 'active',
  invitation_accepted_at = COALESCE(a.invitation_accepted_at, u.confirmed_at, u.last_sign_in_at, now()),
  updated_at = now()
FROM auth.users u
WHERE LOWER(a.email) = LOWER(u.email)
  AND (u.confirmed_at IS NOT NULL OR u.last_sign_in_at IS NOT NULL)
  AND a.status = 'pending';

-- ROBUST HELPER: is_active_admin() with email fallback
CREATE OR REPLACE FUNCTION public.is_active_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_email TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RETURN FALSE;
  END IF;

  -- 1. Direct match by auth user UUID
  IF EXISTS (
    SELECT 1 FROM public.admins
    WHERE id = v_uid AND status = 'active'
  ) THEN
    RETURN TRUE;
  END IF;

  -- 2. Fallback match by auth email
  SELECT email INTO v_email FROM auth.users WHERE id = v_uid;
  IF v_email IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.admins
    WHERE LOWER(email) = LOWER(v_email) AND status = 'active'
  ) THEN
    RETURN TRUE;
  END IF;

  RETURN FALSE;
END;
$$;

-- 1. ENSURE DEFAULT OWNER ON BUSINESSES
ALTER TABLE public.businesses 
ALTER COLUMN created_by SET DEFAULT auth.uid();

-- Trigger to guarantee created_by is always populated with auth.uid() on insert
DROP TRIGGER IF EXISTS trg_business_default_owner ON public.businesses;
DROP FUNCTION IF EXISTS public.handle_business_default_owner() CASCADE;

CREATE OR REPLACE FUNCTION public.handle_business_default_owner()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.created_by IS NULL OR NOT public.is_super_admin() THEN
    NEW.created_by := auth.uid();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE TRIGGER trg_business_default_owner
BEFORE INSERT ON public.businesses
FOR EACH ROW EXECUTE FUNCTION public.handle_business_default_owner();

-- 2. SECURE ADMIN INVITATION ACCEPTANCE RPC
-- Activates the authenticated user's pending admin profile
DROP FUNCTION IF EXISTS public.accept_admin_invitation();
CREATE OR REPLACE FUNCTION public.accept_admin_invitation()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_caller UUID := auth.uid();
  v_admin public.admins%ROWTYPE;
  v_user_email TEXT;
BEGIN
  IF v_caller IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required.');
  END IF;

  -- 1. Find profile by auth.uid()
  SELECT * INTO v_admin FROM public.admins WHERE id = v_caller;

  -- 2. If not found by ID, look up by auth.users email
  IF NOT FOUND THEN
    SELECT email INTO v_user_email FROM auth.users WHERE id = v_caller;
    IF v_user_email IS NOT NULL THEN
      SELECT * INTO v_admin FROM public.admins WHERE LOWER(email) = LOWER(v_user_email);
      IF FOUND THEN
        -- Link admin record to the authenticated user ID
        UPDATE public.admins SET id = v_caller WHERE email = v_admin.email;
        v_admin.id := v_caller;
      END IF;
    END IF;
  END IF;

  IF v_admin.id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'No admin profile found for this account.');
  END IF;

  -- 3. If already active, return success idempotently
  IF v_admin.status = 'active' THEN
    RETURN jsonb_build_object(
      'success', true, 
      'status', 'active', 
      'message', 'Account is already active.',
      'admin_id', v_admin.id
    );
  END IF;

  -- 4. Check eligibility
  IF v_admin.status = 'deactivated' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Account has been deactivated. Please contact Super Admin.');
  END IF;

  -- 5. Transition status to active
  UPDATE public.admins
  SET 
    status = 'active',
    invitation_accepted_at = COALESCE(invitation_accepted_at, now()),
    updated_at = now()
  WHERE id = v_admin.id;

  -- 6. Log administrative activity
  INSERT INTO public.activity_logs (
    performed_by,
    action_type,
    description,
    metadata
  ) VALUES (
    v_caller,
    'INVITATION_ACCEPTED',
    'Admin invitation accepted by ' || v_admin.full_name || ' (' || v_admin.email || ')',
    jsonb_build_object('email', v_admin.email, 'admin_id', v_caller, 'role', v_admin.role)
  );

  -- 7. Insert notification for Super Admins
  BEGIN
    INSERT INTO public.notifications (
      recipient_admin_id,
      title,
      message,
      notification_type
    )
    SELECT 
      id,
      'New Admin Joined',
      v_admin.full_name || ' (' || v_admin.email || ') has accepted their invitation and joined the team.',
      'SYSTEM'
    FROM public.admins
    WHERE role = 'SUPER_ADMIN' AND status = 'active';
  EXCEPTION WHEN OTHERS THEN
    -- Non-blocking notification
  END;

  RETURN jsonb_build_object(
    'success', true, 
    'status', 'active', 
    'admin_id', v_caller,
    'email', v_admin.email,
    'full_name', v_admin.full_name
  );
END;
$$;

-- 3. REPAIR SECURE SUBMIT FOR REVIEW RPC
DROP FUNCTION IF EXISTS public.submit_business(UUID);
DROP FUNCTION IF EXISTS public.submit_business(p_business_id UUID);
CREATE OR REPLACE FUNCTION public.submit_business(p_business_id UUID)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_biz public.businesses%ROWTYPE;
  v_caller UUID := auth.uid();
  v_is_super BOOLEAN := false;
  v_caller_active BOOLEAN := false;
BEGIN
  IF v_caller IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required.');
  END IF;

  -- Check caller admin record
  SELECT (role = 'SUPER_ADMIN'), (status = 'active') 
  INTO v_is_super, v_caller_active 
  FROM public.admins 
  WHERE id = v_caller;

  IF NOT COALESCE(v_caller_active, false) AND NOT COALESCE(v_is_super, false) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Permission denied. Active administrator profile required.');
  END IF;

  -- Fetch business
  SELECT * INTO v_biz FROM public.businesses WHERE id = p_business_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Business listing not found.');
  END IF;

  -- Ensure caller is owner or Super Admin
  IF v_biz.created_by IS DISTINCT FROM v_caller AND NOT COALESCE(v_is_super, false) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Permission denied. You can only submit your own business listings.');
  END IF;

  -- Ensure state is draft
  IF v_biz.status != 'draft' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Only drafts can be submitted for review. Current status: ' || v_biz.status);
  END IF;

  -- Validation of required fields
  IF v_biz.name IS NULL OR trim(v_biz.name) = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Business name is required.');
  END IF;
  IF v_biz.locality IS NULL OR trim(v_biz.locality) = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Business locality is required.');
  END IF;
  IF v_biz.address IS NULL OR trim(v_biz.address) = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Business address is required.');
  END IF;

  -- Transition status
  UPDATE public.businesses
  SET 
    status = 'submitted',
    submitted_at = now(),
    review_notes = null,
    updated_at = now()
  WHERE id = p_business_id;

  -- Log administrative activity
  INSERT INTO public.activity_logs (
    business_id,
    performed_by,
    action_type,
    description,
    metadata
  ) VALUES (
    p_business_id,
    v_caller,
    'BUSINESS_SUBMITTED',
    'Submitted ' || v_biz.name || ' for review',
    jsonb_build_object('business_name', v_biz.name, 'locality', v_biz.locality)
  );

  RETURN jsonb_build_object('success', true, 'status', 'submitted', 'business_id', p_business_id);
END;
$$;

-- 4. SECURE APPROVE & PUBLISH RPC
DROP FUNCTION IF EXISTS public.approve_business(UUID);
DROP FUNCTION IF EXISTS public.approve_business(p_business_id UUID);
CREATE OR REPLACE FUNCTION public.approve_business(p_business_id UUID)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_biz public.businesses%ROWTYPE;
  v_caller UUID := auth.uid();
  v_is_super BOOLEAN := false;
BEGIN
  IF v_caller IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required.');
  END IF;

  SELECT (role = 'SUPER_ADMIN' AND status = 'active') INTO v_is_super FROM public.admins WHERE id = v_caller;
  IF NOT COALESCE(v_is_super, false) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Permission denied. Super Admin role required.');
  END IF;

  SELECT * INTO v_biz FROM public.businesses WHERE id = p_business_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Business listing not found.');
  END IF;

  UPDATE public.businesses
  SET 
    status = 'published',
    approved_by = v_caller,
    approved_at = now(),
    is_archived = false,
    updated_at = now()
  WHERE id = p_business_id;

  -- Activity log
  INSERT INTO public.activity_logs (
    business_id,
    performed_by,
    action_type,
    description,
    metadata
  ) VALUES (
    p_business_id,
    v_caller,
    'BUSINESS_APPROVED',
    'Approved and published business: ' || v_biz.name,
    jsonb_build_object('business_name', v_biz.name, 'approved_by', v_caller)
  );

  RETURN jsonb_build_object('success', true, 'status', 'published', 'business_id', p_business_id);
END;
$$;

-- 5. SECURE REQUEST CHANGES RPC
DROP FUNCTION IF EXISTS public.request_changes_business(UUID, TEXT);
DROP FUNCTION IF EXISTS public.request_changes_business(p_business_id UUID, p_review_notes TEXT);
CREATE OR REPLACE FUNCTION public.request_changes_business(p_business_id UUID, p_review_notes TEXT)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_biz public.businesses%ROWTYPE;
  v_caller UUID := auth.uid();
  v_is_super BOOLEAN := false;
BEGIN
  IF v_caller IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required.');
  END IF;

  SELECT (role = 'SUPER_ADMIN' AND status = 'active') INTO v_is_super FROM public.admins WHERE id = v_caller;
  IF NOT COALESCE(v_is_super, false) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Permission denied. Super Admin role required.');
  END IF;

  IF p_review_notes IS NULL OR trim(p_review_notes) = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Feedback is required when requesting changes.');
  END IF;

  SELECT * INTO v_biz FROM public.businesses WHERE id = p_business_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Business listing not found.');
  END IF;

  UPDATE public.businesses
  SET 
    status = 'draft',
    review_notes = trim(p_review_notes),
    submitted_at = null,
    updated_at = now()
  WHERE id = p_business_id;

  -- Activity log
  INSERT INTO public.activity_logs (
    business_id,
    performed_by,
    action_type,
    description,
    metadata
  ) VALUES (
    p_business_id,
    v_caller,
    'CHANGES_REQUESTED',
    'Requested changes for ' || v_biz.name || ': ' || trim(p_review_notes),
    jsonb_build_object('business_name', v_biz.name, 'review_notes', trim(p_review_notes))
  );

  RETURN jsonb_build_object('success', true, 'status', 'draft', 'business_id', p_business_id);
END;
$$;

-- 6. RPC: GET ALL ADMINS WITH LIVE CONTRIBUTION COUNTS
DROP FUNCTION IF EXISTS public.get_admins_with_contributions();
CREATE OR REPLACE FUNCTION public.get_admins_with_contributions()
RETURNS json
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    json_agg(
      json_build_object(
        'id', a.id,
        'email', a.email,
        'full_name', a.full_name,
        'role', a.role,
        'avatar_url', a.avatar_url,
        'status', a.status,
        'created_at', a.created_at,
        'updated_at', a.updated_at,
        'invited_by', a.invited_by,
        'invited_at', a.invited_at,
        'invitation_accepted_at', a.invitation_accepted_at,
        'deactivated_at', a.deactivated_at,
        'total_submissions', (
          SELECT count(*)::int FROM public.businesses b 
          WHERE b.created_by = a.id AND b.is_archived = false
        ),
        'approved_count', (
          SELECT count(*)::int FROM public.businesses b 
          WHERE b.created_by = a.id AND b.status = 'published' AND b.is_archived = false
        )
      ) ORDER BY a.created_at DESC
    ),
    '[]'::json
  )
  FROM public.admins a;
$$;

-- 7. REPAIR ALL ROW LEVEL SECURITY (RLS) POLICIES ON BUSINESSES
ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;

-- Drop obsolete policies on businesses to ensure clean recreation
DROP POLICY IF EXISTS "Super Admins have full access to businesses" ON public.businesses;
DROP POLICY IF EXISTS "Public directory visibility" ON public.businesses;
DROP POLICY IF EXISTS "Admins can view own or published businesses" ON public.businesses;
DROP POLICY IF EXISTS "Admins can insert drafts or submissions" ON public.businesses;
DROP POLICY IF EXISTS "Admins can update own drafts only" ON public.businesses;
DROP POLICY IF EXISTS "Admins can delete own drafts" ON public.businesses;

-- Super Admins: Unrestricted control
CREATE POLICY "Super Admins have full access to businesses"
ON public.businesses
FOR ALL
TO authenticated
USING (public.is_super_admin())
WITH CHECK (public.is_super_admin());

-- Public & Visitors: Read published, non-archived listings only
CREATE POLICY "Public directory visibility"
ON public.businesses
FOR SELECT
TO anon, authenticated
USING (status = 'published' AND is_archived = false);

-- Normal Admins: Read own submissions/drafts or published listings
CREATE POLICY "Admins can view own or published businesses"
ON public.businesses
FOR SELECT
TO authenticated
USING (
  public.is_active_admin() AND (
    status = 'published' OR created_by = auth.uid()
  )
);

-- Normal Admins: Insert drafts or submissions owned by themselves
CREATE POLICY "Admins can insert drafts or submissions"
ON public.businesses
FOR INSERT
TO authenticated
WITH CHECK (
  public.is_active_admin() AND 
  COALESCE(created_by, auth.uid()) = auth.uid() AND 
  status IN ('draft', 'submitted')
);

-- Normal Admins: Update their own drafts only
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

-- Normal Admins: Delete their own draft listings
CREATE POLICY "Admins can delete own drafts"
ON public.businesses
FOR DELETE
TO authenticated
USING (
  public.is_active_admin() AND 
  created_by = auth.uid() AND 
  status = 'draft'
);

-- 8. REPAIR RLS POLICIES ON ADMINS TABLE
ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Super Admins can manage all admins" ON public.admins;
DROP POLICY IF EXISTS "Admins can view active admin profiles" ON public.admins;
DROP POLICY IF EXISTS "Users can view own admin profile" ON public.admins;

-- Super Admin: Full control over admins
CREATE POLICY "Super Admins can manage all admins"
ON public.admins
FOR ALL
TO authenticated
USING (public.is_super_admin())
WITH CHECK (public.is_super_admin());

-- Active admins can view active admin profiles
CREATE POLICY "Admins can view active admin profiles"
ON public.admins
FOR SELECT
TO authenticated
USING (public.is_active_admin());

-- Every authenticated user can always view their own admin profile
DROP POLICY IF EXISTS "Users can view own admin profile" ON public.admins;
CREATE POLICY "Users can view own admin profile"
ON public.admins
FOR SELECT
TO authenticated
USING (id = auth.uid() OR LOWER(email) = LOWER(auth.jwt()->>'email'));

-- Authenticated users can activate their own pending profile during invitation acceptance
DROP POLICY IF EXISTS "Users can activate their own pending profile" ON public.admins;
CREATE POLICY "Users can activate their own pending profile"
ON public.admins
FOR UPDATE
TO authenticated
USING (id = auth.uid() OR LOWER(email) = LOWER(auth.jwt()->>'email'))
WITH CHECK (id = auth.uid() OR LOWER(email) = LOWER(auth.jwt()->>'email'));

-- 9. REPAIR RLS POLICIES ON MENU CATEGORIES & ITEMS
ALTER TABLE public.menu_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Super Admins full access to menu categories" ON public.menu_categories;
DROP POLICY IF EXISTS "Public can view menu categories for published businesses" ON public.menu_categories;
DROP POLICY IF EXISTS "Admins can manage menu categories for their drafts" ON public.menu_categories;

CREATE POLICY "Super Admins full access to menu categories"
ON public.menu_categories FOR ALL TO authenticated
USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

CREATE POLICY "Public can view menu categories for published businesses"
ON public.menu_categories FOR SELECT TO anon, authenticated
USING (EXISTS (SELECT 1 FROM public.businesses b WHERE b.id = menu_categories.business_id AND b.status = 'published' AND b.is_archived = false));

CREATE POLICY "Admins can manage menu categories for their drafts"
ON public.menu_categories FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.businesses b WHERE b.id = menu_categories.business_id AND (b.created_by = auth.uid() OR public.is_super_admin()) AND b.status = 'draft'))
WITH CHECK (EXISTS (SELECT 1 FROM public.businesses b WHERE b.id = menu_categories.business_id AND (b.created_by = auth.uid() OR public.is_super_admin()) AND b.status = 'draft'));

DROP POLICY IF EXISTS "Super Admins full access to menu items" ON public.menu_items;
DROP POLICY IF EXISTS "Public can view menu items for published businesses" ON public.menu_items;
DROP POLICY IF EXISTS "Admins can manage menu items for their drafts" ON public.menu_items;

CREATE POLICY "Super Admins full access to menu items"
ON public.menu_items FOR ALL TO authenticated
USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

CREATE POLICY "Public can view menu items for published businesses"
ON public.menu_items FOR SELECT TO anon, authenticated
USING (EXISTS (SELECT 1 FROM public.businesses b WHERE b.id = menu_items.business_id AND b.status = 'published' AND b.is_archived = false));

CREATE POLICY "Admins can manage menu items for their drafts"
ON public.menu_items FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.businesses b WHERE b.id = menu_items.business_id AND (b.created_by = auth.uid() OR public.is_super_admin()) AND b.status = 'draft'))
WITH CHECK (EXISTS (SELECT 1 FROM public.businesses b WHERE b.id = menu_items.business_id AND (b.created_by = auth.uid() OR public.is_super_admin()) AND b.status = 'draft'));

-- 10. REPAIR AUTOMATIC NOTIFICATIONS TRIGGER
DROP TRIGGER IF EXISTS trg_business_notification ON public.businesses;
DROP FUNCTION IF EXISTS public.trg_business_status_notification() CASCADE;

CREATE OR REPLACE FUNCTION public.trg_business_status_notification()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- 1. Notification when business is approved/published (to creator)
  IF NEW.status = 'published' AND OLD.status != 'published' AND NEW.created_by IS NOT NULL THEN
    INSERT INTO public.notifications (
      recipient_admin_id,
      business_id,
      title,
      message,
      notification_type
    ) VALUES (
      NEW.created_by,
      NEW.id,
      'Business Published!',
      'Congratulations! ' || NEW.name || ' is now published and live on ZipBi.',
      'BUSINESS_PUBLISHED'
    );
  END IF;

  -- 2. Notification when changes are requested (to creator)
  IF NEW.status = 'draft' AND OLD.status = 'submitted' AND NEW.created_by IS NOT NULL THEN
    INSERT INTO public.notifications (
      recipient_admin_id,
      business_id,
      title,
      message,
      notification_type
    ) VALUES (
      NEW.created_by,
      NEW.id,
      'Changes Requested',
      COALESCE(NEW.review_notes, 'The ZipBi team has requested some changes for ' || NEW.name || '.'),
      'CHANGES_REQUESTED'
    );
  END IF;

  -- 3. Notification when business is submitted (to all active Super Admins)
  IF NEW.status = 'submitted' AND (OLD.status IS DISTINCT FROM 'submitted') THEN
    DECLARE
      v_super_id UUID;
      v_creator_name TEXT;
    BEGIN
      SELECT full_name INTO v_creator_name FROM public.admins WHERE id = NEW.created_by;
      FOR v_super_id IN 
        SELECT id FROM public.admins WHERE role = 'SUPER_ADMIN' AND status = 'active'
      LOOP
        INSERT INTO public.notifications (
          recipient_admin_id,
          business_id,
          title,
          message,
          notification_type
        ) VALUES (
          v_super_id,
          NEW.id,
          'New Listing Submitted',
          COALESCE(v_creator_name, 'An admin') || ' submitted "' || NEW.name || '" for review.',
          'BUSINESS_SUBMITTED'
        );
      END LOOP;
    END;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_business_notification ON public.businesses;
CREATE TRIGGER trg_business_notification
AFTER UPDATE OF status ON public.businesses
FOR EACH ROW
EXECUTE FUNCTION public.trg_business_status_notification();
