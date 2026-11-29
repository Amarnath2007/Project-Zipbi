-- ============================================================================
-- ZIPBI DATABASE MIGRATION: 012_permanent_business_deletion.sql
-- Description: Transactional permanent deletion of businesses and all related
--              records (menu, categories, items, feedback, notifications)
--              restricted exclusively to active Super Administrators.
-- ============================================================================

DROP FUNCTION IF EXISTS public.delete_business_permanently(UUID);
DROP FUNCTION IF EXISTS public.delete_business_permanently(p_business_id UUID);

CREATE OR REPLACE FUNCTION public.delete_business_permanently(p_business_id UUID)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller UUID := auth.uid();
  v_is_super BOOLEAN := false;
  v_biz public.businesses%ROWTYPE;
BEGIN
  -- 1. Authentication check
  IF v_caller IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Authentication required.'
    );
  END IF;

  -- 2. Authorization check: Only active Super Admins can permanently delete
  SELECT (role = 'SUPER_ADMIN' AND status = 'active')
  INTO v_is_super
  FROM public.admins
  WHERE id = v_caller;

  IF NOT COALESCE(v_is_super, false) THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Permission denied. Only active Super Administrators can permanently delete businesses.'
    );
  END IF;

  -- 3. Verify business exists and capture audit details
  SELECT * INTO v_biz 
  FROM public.businesses 
  WHERE id = p_business_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Business listing not found or already deleted.'
    );
  END IF;

  -- 4. Transactional deletion of dependent / child records in safe order
  -- A. Business Feedback History
  DELETE FROM public.business_feedback 
  WHERE business_id = p_business_id;

  -- B. Business Notifications
  DELETE FROM public.notifications 
  WHERE business_id = p_business_id;

  -- C. Menu Items
  DELETE FROM public.menu_items 
  WHERE business_id = p_business_id;

  -- D. Menu Categories
  DELETE FROM public.menu_categories 
  WHERE business_id = p_business_id;

  -- E. Decouple existing activity logs to preserve historical audit trail
  UPDATE public.activity_logs 
  SET business_id = NULL 
  WHERE business_id = p_business_id;

  -- F. Permanently delete the business record
  DELETE FROM public.businesses 
  WHERE id = p_business_id;

  -- 5. Record permanent deletion event in platform activity logs
  INSERT INTO public.activity_logs (
    business_id,
    performed_by,
    action_type,
    description,
    metadata
  ) VALUES (
    NULL,
    v_caller,
    'BUSINESS_DELETED',
    'Permanently deleted business: ' || v_biz.name || ' (' || v_biz.locality || ')',
    jsonb_build_object(
      'deleted_business_id', p_business_id,
      'business_name', v_biz.name,
      'category', v_biz.category,
      'locality', v_biz.locality,
      'created_by', v_biz.created_by,
      'cover_photo_url', v_biz.cover_photo_url,
      'menu_pdf_drive_link', v_biz.menu_pdf_drive_link,
      'deleted_at', now()
    )
  );

  RETURN jsonb_build_object(
    'success', true,
    'business_id', p_business_id,
    'name', v_biz.name,
    'cover_photo_url', v_biz.cover_photo_url,
    'menu_pdf_drive_link', v_biz.menu_pdf_drive_link,
    'message', 'Business and all associated records permanently deleted.'
  );
END;
$$;

-- Grant execution permission to authenticated users (function internally validates SUPER_ADMIN)
GRANT EXECUTE ON FUNCTION public.delete_business_permanently(UUID) TO authenticated;
