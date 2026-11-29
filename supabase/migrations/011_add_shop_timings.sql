-- ============================================================================
-- ZIPBI DATABASE MIGRATION: 011_add_shop_timings.sql
-- Description: Adds compulsory general shop timings (e.g. 9:00 AM – 10:00 PM)
--              to public.businesses and enforces it in submit_business RPC.
-- ============================================================================

-- 1. ADD shop_timings COLUMN TO public.businesses
ALTER TABLE public.businesses 
ADD COLUMN IF NOT EXISTS shop_timings TEXT DEFAULT '9:00 AM – 10:00 PM';

-- 2. BACKFILL EXISTING BUSINESSES WITHOUT SHOP TIMINGS
UPDATE public.businesses
SET shop_timings = '9:00 AM – 10:00 PM'
WHERE shop_timings IS NULL OR trim(shop_timings) = '';

-- 3. UPDATE SUBMIT_BUSINESS RPC TO VALIDATE COMPULSORY SHOP TIMINGS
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

  -- Validation of mandatory fields:
  -- 1. Business Name (Mandatory)
  IF v_biz.name IS NULL OR trim(v_biz.name) = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Business name is required.');
  END IF;

  -- 2. Locality (Mandatory)
  IF v_biz.locality IS NULL OR trim(v_biz.locality) = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Business locality is required.');
  END IF;

  -- 3. Google Maps Link (Mandatory)
  IF v_biz.google_maps_url IS NULL OR trim(v_biz.google_maps_url) = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Google Maps link is required for all business submissions.');
  END IF;

  -- 4. Shop Timings (Mandatory)
  IF (v_biz.shop_timings IS NULL OR trim(v_biz.shop_timings) = '') AND (v_biz.opening_hours IS NULL) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Shop Timings (opening and closing time) are required for all business submissions.');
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
    admin_id,
    action_type,
    target_entity,
    target_id,
    details
  ) VALUES (
    v_caller,
    'BUSINESS_SUBMITTED',
    'business',
    p_business_id,
    jsonb_build_object(
      'business_name', v_biz.name,
      'locality', v_biz.locality,
      'shop_timings', COALESCE(v_biz.shop_timings, '9:00 AM – 10:00 PM'),
      'category', v_biz.category
    )
  );

  RETURN jsonb_build_object(
    'success', true,
    'message', 'Business submitted successfully for review.',
    'business_id', p_business_id
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_business(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_business(UUID) TO anon;
