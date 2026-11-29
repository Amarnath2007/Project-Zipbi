-- ============================================================================
-- Migration 013: Direct Media Storage, WebP Optimisation & Google Drive Archival
-- ============================================================================

-- 1. ADD MEDIA & ARCHIVAL COLUMNS TO businesses TABLE
ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS cover_image_storage_path TEXT,
  ADD COLUMN IF NOT EXISTS cover_image_public_320_path TEXT,
  ADD COLUMN IF NOT EXISTS cover_image_public_640_path TEXT,
  ADD COLUMN IF NOT EXISTS cover_image_public_1200_path TEXT,
  ADD COLUMN IF NOT EXISTS menu_pdf_storage_path TEXT,
  ADD COLUMN IF NOT EXISTS menu_pdf_public_path TEXT,
  ADD COLUMN IF NOT EXISTS cover_image_drive_file_id TEXT,
  ADD COLUMN IF NOT EXISTS menu_pdf_drive_file_id TEXT,
  ADD COLUMN IF NOT EXISTS drive_folder_id TEXT,
  ADD COLUMN IF NOT EXISTS media_archival_status TEXT DEFAULT 'not_applicable',
  ADD COLUMN IF NOT EXISTS media_archived_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS media_archival_error TEXT;

-- Add check constraint for media_archival_status
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'businesses_media_archival_status_check'
  ) THEN
    ALTER TABLE public.businesses
      ADD CONSTRAINT businesses_media_archival_status_check
      CHECK (media_archival_status IN ('pending', 'processing', 'completed', 'failed', 'not_applicable'));
  END IF;
END $$;

-- Indexes for status lookups
CREATE INDEX IF NOT EXISTS idx_businesses_archival_status ON public.businesses(media_archival_status);

-- ============================================================================
-- 2. CREATE SUPABASE STORAGE BUCKETS
-- ============================================================================

-- Bucket 1: business-submissions (Private - Original Cover Photos)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'business-submissions',
  'business-submissions',
  false,
  5242880,
  ARRAY['image/jpeg', 'image/jpg', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg', 'image/jpg', 'image/webp'];

-- Bucket 2: menu-submissions (Private - Original PDF Menu Cards)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'menu-submissions',
  'menu-submissions',
  false,
  5242880,
  ARRAY['application/pdf']
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['application/pdf'];

-- Bucket 3: business-public (Public - Optimized 320/640/1200 WebP Images)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'business-public',
  'business-public',
  true,
  5242880,
  ARRAY['image/webp', 'image/jpeg', 'image/jpg', 'image/png']
)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/webp', 'image/jpeg', 'image/jpg', 'image/png'];

-- Bucket 4: menu-public (Public - Verified Public Menu PDFs)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'menu-public',
  'menu-public',
  true,
  5242880,
  ARRAY['application/pdf']
)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['application/pdf'];

-- ============================================================================
-- 3. STORAGE ROW-LEVEL SECURITY POLICIES (storage.objects)
-- ============================================================================

-- Note: RLS is enabled on storage.objects by default in Supabase.
-- Do NOT run 'ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY' as standard
-- database roles (postgres) do not own the internal storage.objects table.

-- Clean existing policies for these 4 buckets to ensure idempotency
DROP POLICY IF EXISTS "Admins can view own submission cover images" ON storage.objects;
DROP POLICY IF EXISTS "Admins can upload own submission cover images" ON storage.objects;
DROP POLICY IF EXISTS "Admins can update own submission cover images" ON storage.objects;
DROP POLICY IF EXISTS "Admins can delete own submission cover images" ON storage.objects;

DROP POLICY IF EXISTS "Admins can view own submission menu pdfs" ON storage.objects;
DROP POLICY IF EXISTS "Admins can upload own submission menu pdfs" ON storage.objects;
DROP POLICY IF EXISTS "Admins can update own submission menu pdfs" ON storage.objects;
DROP POLICY IF EXISTS "Admins can delete own submission menu pdfs" ON storage.objects;

DROP POLICY IF EXISTS "Public can view business-public assets" ON storage.objects;
DROP POLICY IF EXISTS "Public can view menu-public assets" ON storage.objects;
DROP POLICY IF EXISTS "Super Admins can manage business-public assets" ON storage.objects;
DROP POLICY IF EXISTS "Super Admins can manage menu-public assets" ON storage.objects;

-- 3A. Policies for business-submissions (Private)
CREATE POLICY "Admins can view own submission cover images"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'business-submissions' AND
  (
    (storage.foldername(name))[1] = auth.uid()::text OR
    EXISTS (
      SELECT 1 FROM public.admins
      WHERE admins.id = auth.uid() AND admins.role = 'SUPER_ADMIN' AND admins.status = 'active'
    )
  )
);

CREATE POLICY "Admins can upload own submission cover images"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'business-submissions' AND
  (
    (storage.foldername(name))[1] = auth.uid()::text OR
    EXISTS (
      SELECT 1 FROM public.admins
      WHERE admins.id = auth.uid() AND admins.role = 'SUPER_ADMIN' AND admins.status = 'active'
    )
  )
);

CREATE POLICY "Admins can update own submission cover images"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'business-submissions' AND
  (
    (storage.foldername(name))[1] = auth.uid()::text OR
    EXISTS (
      SELECT 1 FROM public.admins
      WHERE admins.id = auth.uid() AND admins.role = 'SUPER_ADMIN' AND admins.status = 'active'
    )
  )
);

CREATE POLICY "Admins can delete own submission cover images"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'business-submissions' AND
  (
    (storage.foldername(name))[1] = auth.uid()::text OR
    EXISTS (
      SELECT 1 FROM public.admins
      WHERE admins.id = auth.uid() AND admins.role = 'SUPER_ADMIN' AND admins.status = 'active'
    )
  )
);

-- 3B. Policies for menu-submissions (Private)
CREATE POLICY "Admins can view own submission menu pdfs"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'menu-submissions' AND
  (
    (storage.foldername(name))[1] = auth.uid()::text OR
    EXISTS (
      SELECT 1 FROM public.admins
      WHERE admins.id = auth.uid() AND admins.role = 'SUPER_ADMIN' AND admins.status = 'active'
    )
  )
);

CREATE POLICY "Admins can upload own submission menu pdfs"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'menu-submissions' AND
  (
    (storage.foldername(name))[1] = auth.uid()::text OR
    EXISTS (
      SELECT 1 FROM public.admins
      WHERE admins.id = auth.uid() AND admins.role = 'SUPER_ADMIN' AND admins.status = 'active'
    )
  )
);

CREATE POLICY "Admins can update own submission menu pdfs"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'menu-submissions' AND
  (
    (storage.foldername(name))[1] = auth.uid()::text OR
    EXISTS (
      SELECT 1 FROM public.admins
      WHERE admins.id = auth.uid() AND admins.role = 'SUPER_ADMIN' AND admins.status = 'active'
    )
  )
);

CREATE POLICY "Admins can delete own submission menu pdfs"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'menu-submissions' AND
  (
    (storage.foldername(name))[1] = auth.uid()::text OR
    EXISTS (
      SELECT 1 FROM public.admins
      WHERE admins.id = auth.uid() AND admins.role = 'SUPER_ADMIN' AND admins.status = 'active'
    )
  )
);

-- 3C. Policies for business-public & menu-public (Public Read)
CREATE POLICY "Public can view business-public assets"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'business-public');

CREATE POLICY "Public can view menu-public assets"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'menu-public');

CREATE POLICY "Super Admins can manage business-public assets"
ON storage.objects FOR ALL
TO authenticated
USING (
  (bucket_id = 'business-public' OR bucket_id = 'menu-public') AND
  EXISTS (
    SELECT 1 FROM public.admins
    WHERE admins.id = auth.uid() AND admins.role = 'SUPER_ADMIN' AND admins.status = 'active'
  )
)
WITH CHECK (
  (bucket_id = 'business-public' OR bucket_id = 'menu-public') AND
  EXISTS (
    SELECT 1 FROM public.admins
    WHERE admins.id = auth.uid() AND admins.role = 'SUPER_ADMIN' AND admins.status = 'active'
  )
);

-- ============================================================================
-- 4. RPC: RECORD MEDIA PUBLICATION
-- ============================================================================
CREATE OR REPLACE FUNCTION public.record_media_publication(
  p_business_id UUID,
  p_cover_public_320 TEXT,
  p_cover_public_640 TEXT,
  p_cover_public_1200 TEXT,
  p_menu_public TEXT DEFAULT NULL,
  p_cover_url TEXT DEFAULT NULL,
  p_menu_pdf_url TEXT DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_is_super BOOLEAN;
  v_caller_id UUID;
  v_current_status TEXT;
BEGIN
  v_caller_id := auth.uid();
  
  -- Verify super admin
  SELECT (role = 'SUPER_ADMIN' AND status = 'active') INTO v_is_super
  FROM public.admins WHERE id = v_caller_id;

  IF v_is_super IS NOT TRUE THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: Only active Super Admins can publish media');
  END IF;

  -- Verify business exists
  SELECT status INTO v_current_status FROM public.businesses WHERE id = p_business_id;
  IF v_current_status IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Business not found');
  END IF;

  -- Update business record with published paths
  UPDATE public.businesses
  SET
    cover_image_public_320_path = p_cover_public_320,
    cover_image_public_640_path = p_cover_public_640,
    cover_image_public_1200_path = p_cover_public_1200,
    menu_pdf_public_path = p_menu_public,
    cover_photo_url = COALESCE(p_cover_url, cover_photo_url),
    menu_pdf_drive_link = COALESCE(p_menu_pdf_url, menu_pdf_drive_link),
    status = 'published',
    approved_by = v_caller_id,
    approved_at = NOW(),
    is_archived = false,
    media_archival_status = 'pending',
    updated_at = NOW()
  WHERE id = p_business_id;

  -- Create activity log
  INSERT INTO public.activity_logs (
    admin_id,
    action_type,
    business_id,
    description,
    metadata
  ) VALUES (
    v_caller_id,
    'BUSINESS_APPROVED',
    p_business_id,
    'Approved and published business with optimized WebP media',
    jsonb_build_object(
      'cover_320', p_cover_public_320,
      'cover_640', p_cover_public_640,
      'cover_1200', p_cover_public_1200,
      'menu_public', p_menu_public,
      'archival_status', 'pending'
    )
  );

  RETURN jsonb_build_object('success', true);
END;
$$;

-- ============================================================================
-- 5. RPC: UPDATE MEDIA ARCHIVAL STATUS
-- ============================================================================
CREATE OR REPLACE FUNCTION public.update_media_archival_status(
  p_business_id UUID,
  p_status TEXT,
  p_drive_folder_id TEXT DEFAULT NULL,
  p_cover_drive_id TEXT DEFAULT NULL,
  p_menu_drive_id TEXT DEFAULT NULL,
  p_error TEXT DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  UPDATE public.businesses
  SET
    media_archival_status = p_status,
    drive_folder_id = COALESCE(p_drive_folder_id, drive_folder_id),
    cover_image_drive_file_id = COALESCE(p_cover_drive_id, cover_image_drive_file_id),
    menu_pdf_drive_file_id = COALESCE(p_menu_drive_id, menu_pdf_drive_file_id),
    media_archived_at = CASE WHEN p_status = 'completed' THEN NOW() ELSE media_archived_at END,
    media_archival_error = p_error,
    updated_at = NOW()
  WHERE id = p_business_id;

  RETURN jsonb_build_object('success', true);
END;
$$;
