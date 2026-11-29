-- ==============================================================================
-- ZIPBI DATABASE MIGRATION - BUSINESS SUBMISSION ENHANCEMENTS
-- Migration: 009_business_submission_enhancements.sql
-- Operating City: Coimbatore, Tamil Nadu
-- ==============================================================================

-- 1. MAKE ADDRESS OPTIONAL ON BUSINESSES
ALTER TABLE public.businesses 
ALTER COLUMN address DROP NOT NULL;

-- 2. MIGRATE PRICE LEVEL TO STABLE VALUES & MAKE OPTIONAL
-- Drop previous check constraint on price_level
ALTER TABLE public.businesses 
DROP CONSTRAINT IF EXISTS businesses_price_level_check;

-- Drop default value ('₹₹')
ALTER TABLE public.businesses 
ALTER COLUMN price_level DROP DEFAULT;

-- Allow NULL
ALTER TABLE public.businesses 
ALTER COLUMN price_level DROP NOT NULL;

-- Migrate existing legacy price_level values
UPDATE public.businesses
SET price_level = CASE
  WHEN price_level = '₹' THEN 'budget'
  WHEN price_level = '₹₹' THEN 'mid_range'
  WHEN price_level = '₹₹₹' THEN 'premium'
  WHEN price_level = '₹₹₹₹' THEN 'luxury'
  WHEN price_level IN ('budget', 'mid_range', 'premium', 'luxury') THEN price_level
  ELSE NULL
END;

-- Add new check constraint for stable price level values
ALTER TABLE public.businesses 
ADD CONSTRAINT businesses_price_level_check 
CHECK (price_level IS NULL OR price_level IN ('budget', 'mid_range', 'premium', 'luxury'));

-- 3. ADD GOOGLE DRIVE PDF MENU CARD COLUMNS
ALTER TABLE public.businesses 
ADD COLUMN IF NOT EXISTS menu_pdf_drive_link TEXT;

ALTER TABLE public.businesses 
ADD COLUMN IF NOT EXISTS menu_pdf_drive_id TEXT;

-- 4. UPDATE SUBMIT_BUSINESS RPC (MANDATORY MAPS LINK, OPTIONAL ADDRESS)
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

  -- Validation of required fields (Google Maps & Locality are required; Address is optional)
  IF v_biz.name IS NULL OR trim(v_biz.name) = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Business name is required.');
  END IF;

  IF v_biz.locality IS NULL OR trim(v_biz.locality) = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Business locality is required.');
  END IF;

  IF v_biz.google_maps_url IS NULL OR trim(v_biz.google_maps_url) = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Google Maps link is required for all business submissions.');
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
    jsonb_build_object(
      'business_name', v_biz.name, 
      'locality', v_biz.locality,
      'has_menu_pdf', (v_biz.menu_pdf_drive_link IS NOT NULL AND trim(v_biz.menu_pdf_drive_link) != ''),
      'price_level', v_biz.price_level
    )
  );

  RETURN jsonb_build_object('success', true, 'status', 'submitted', 'business_id', p_business_id);
END;
$$;
