-- ==============================================================================
-- ZIPBI DATABASE MIGRATION - REVERIFICATION & DIRECT REVIEW ENHANCEMENTS
-- Migration: 010_reverification_and_review_enhancements.sql
-- Operating City: Coimbatore, Tamil Nadu
-- ==============================================================================

-- 1. ADD REVERIFICATION & EDITORIAL TRACKING TO BUSINESSES
ALTER TABLE public.businesses 
ADD COLUMN IF NOT EXISTS reverification_required BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.businesses 
ADD COLUMN IF NOT EXISTS reverification_reason TEXT;

ALTER TABLE public.businesses 
ADD COLUMN IF NOT EXISTS reverification_requested_by UUID REFERENCES public.admins(id) ON DELETE SET NULL;

ALTER TABLE public.businesses 
ADD COLUMN IF NOT EXISTS reverification_requested_at TIMESTAMPTZ;

ALTER TABLE public.businesses 
ADD COLUMN IF NOT EXISTS reverification_completed_at TIMESTAMPTZ;

ALTER TABLE public.businesses 
ADD COLUMN IF NOT EXISTS last_edited_by UUID REFERENCES public.admins(id) ON DELETE SET NULL;

ALTER TABLE public.businesses 
ADD COLUMN IF NOT EXISTS last_edited_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_businesses_reverification 
ON public.businesses(reverification_required) 
WHERE reverification_required = true;

-- 2. CREATE PERMANENT BUSINESS FEEDBACK HISTORY TABLE
CREATE TABLE IF NOT EXISTS public.business_feedback (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES public.admins(id) ON DELETE CASCADE,
  feedback_type TEXT NOT NULL DEFAULT 'FEEDBACK' 
    CHECK (feedback_type IN ('FEEDBACK', 'REVERIFICATION_REQUEST', 'CHANGES_REQUESTED', 'REVERIFICATION_CONFIRMATION')),
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_business_feedback_business 
ON public.business_feedback(business_id, created_at DESC);

-- 3. ENABLE RLS ON BUSINESS_FEEDBACK
ALTER TABLE public.business_feedback ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Super Admins have full access to business feedback" ON public.business_feedback;
CREATE POLICY "Super Admins have full access to business feedback"
ON public.business_feedback
FOR ALL
TO authenticated
USING (public.is_super_admin())
WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "Admins can view feedback for their own businesses" ON public.business_feedback;
CREATE POLICY "Admins can view feedback for their own businesses"
ON public.business_feedback
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.businesses b
    WHERE b.id = business_feedback.business_id
    AND b.created_by = auth.uid()
  )
);

DROP POLICY IF EXISTS "Admins can insert confirmation feedback for their own businesses" ON public.business_feedback;
CREATE POLICY "Admins can insert confirmation feedback for their own businesses"
ON public.business_feedback
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = author_id
  AND EXISTS (
    SELECT 1 FROM public.businesses b
    WHERE b.id = business_feedback.business_id
    AND b.created_by = auth.uid()
  )
);

-- 4. RPC: REQUIRE REVERIFICATION (SUPER ADMIN ONLY)
DROP FUNCTION IF EXISTS public.require_reverification(UUID, TEXT);
DROP FUNCTION IF EXISTS public.require_reverification(p_business_id UUID, p_reason TEXT);

CREATE OR REPLACE FUNCTION public.require_reverification(
  p_business_id UUID,
  p_reason TEXT
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_biz public.businesses%ROWTYPE;
  v_caller UUID := auth.uid();
  v_is_super BOOLEAN := false;
  v_author_name TEXT;
BEGIN
  IF v_caller IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required.');
  END IF;

  SELECT (role = 'SUPER_ADMIN' AND status = 'active'), full_name
  INTO v_is_super, v_author_name
  FROM public.admins
  WHERE id = v_caller;

  IF NOT COALESCE(v_is_super, false) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Permission denied. Super Admin role required.');
  END IF;

  IF p_reason IS NULL OR trim(p_reason) = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'A reason note is required when requesting reverification.');
  END IF;

  SELECT * INTO v_biz FROM public.businesses WHERE id = p_business_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Business listing not found.');
  END IF;

  -- Update business record: keep existing status (e.g. submitted), set reverification flags
  UPDATE public.businesses
  SET 
    reverification_required = true,
    reverification_reason = trim(p_reason),
    reverification_requested_by = v_caller,
    reverification_requested_at = now(),
    reverification_completed_at = null,
    review_notes = trim(p_reason),
    updated_at = now()
  WHERE id = p_business_id;

  -- Add to permanent feedback history
  INSERT INTO public.business_feedback (
    business_id,
    author_id,
    feedback_type,
    message
  ) VALUES (
    p_business_id,
    v_caller,
    'REVERIFICATION_REQUEST',
    trim(p_reason)
  );

  -- Notify the creator
  IF v_biz.created_by IS NOT NULL THEN
    INSERT INTO public.notifications (
      recipient_admin_id,
      business_id,
      title,
      message,
      notification_type
    ) VALUES (
      v_biz.created_by,
      p_business_id,
      'Reverification Required',
      'Super Admin has requested reverification for ' || v_biz.name || ': ' || trim(p_reason),
      'REVERIFICATION_REQUIRED'
    );
  END IF;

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
    'REVERIFICATION_REQUESTED',
    'Requested reverification for ' || v_biz.name,
    jsonb_build_object(
      'business_name', v_biz.name,
      'reason', trim(p_reason),
      'requested_by_name', v_author_name
    )
  );

  RETURN jsonb_build_object(
    'success', true,
    'business_id', p_business_id,
    'reverification_required', true
  );
END;
$$;

-- 5. RPC: CONFIRM REVERIFICATION (CREATOR OR SUPER ADMIN)
DROP FUNCTION IF EXISTS public.confirm_reverification(UUID, TEXT);
DROP FUNCTION IF EXISTS public.confirm_reverification(p_business_id UUID, p_notes TEXT);

CREATE OR REPLACE FUNCTION public.confirm_reverification(
  p_business_id UUID,
  p_notes TEXT DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_biz public.businesses%ROWTYPE;
  v_caller UUID := auth.uid();
  v_is_super BOOLEAN := false;
  v_caller_name TEXT;
  v_super_record RECORD;
BEGIN
  IF v_caller IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required.');
  END IF;

  SELECT (role = 'SUPER_ADMIN' AND status = 'active'), full_name
  INTO v_is_super, v_caller_name
  FROM public.admins
  WHERE id = v_caller;

  SELECT * INTO v_biz FROM public.businesses WHERE id = p_business_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Business listing not found.');
  END IF;

  -- Check ownership
  IF v_biz.created_by IS DISTINCT FROM v_caller AND NOT COALESCE(v_is_super, false) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Permission denied. Only listing owner or Super Admin can confirm reverification.');
  END IF;

  -- Clear reverification requirement, keep status submitted for Super Admin final review
  UPDATE public.businesses
  SET 
    reverification_required = false,
    reverification_completed_at = now(),
    updated_at = now()
  WHERE id = p_business_id;

  -- If notes provided, log feedback
  IF p_notes IS NOT NULL AND trim(p_notes) != '' THEN
    INSERT INTO public.business_feedback (
      business_id,
      author_id,
      feedback_type,
      message
    ) VALUES (
      p_business_id,
      v_caller,
      'REVERIFICATION_CONFIRMATION',
      trim(p_notes)
    );
  END IF;

  -- Notify Super Admins
  FOR v_super_record IN 
    SELECT id FROM public.admins WHERE role = 'SUPER_ADMIN' AND status = 'active'
  LOOP
    INSERT INTO public.notifications (
      recipient_admin_id,
      business_id,
      title,
      message,
      notification_type
    ) VALUES (
      v_super_record.id,
      p_business_id,
      'Reverification Confirmed',
      COALESCE(v_caller_name, 'Admin') || ' confirmed details for ' || v_biz.name || '. Listing is ready for final approval.',
      'REVERIFICATION_CONFIRMED'
    );
  END LOOP;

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
    'REVERIFICATION_CONFIRMED',
    'Confirmed details and resubmitted ' || v_biz.name || ' for final verification',
    jsonb_build_object(
      'business_name', v_biz.name,
      'notes', p_notes,
      'confirmed_by_name', v_caller_name
    )
  );

  RETURN jsonb_build_object(
    'success', true,
    'business_id', p_business_id,
    'reverification_required', false
  );
END;
$$;

-- 6. RPC: SEND DIRECT BUSINESS FEEDBACK (SUPER ADMIN ONLY)
DROP FUNCTION IF EXISTS public.send_business_feedback(UUID, TEXT);
DROP FUNCTION IF EXISTS public.send_business_feedback(p_business_id UUID, p_message TEXT);

CREATE OR REPLACE FUNCTION public.send_business_feedback(
  p_business_id UUID,
  p_message TEXT
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_biz public.businesses%ROWTYPE;
  v_caller UUID := auth.uid();
  v_is_super BOOLEAN := false;
  v_caller_name TEXT;
BEGIN
  IF v_caller IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required.');
  END IF;

  SELECT (role = 'SUPER_ADMIN' AND status = 'active'), full_name
  INTO v_is_super, v_caller_name
  FROM public.admins
  WHERE id = v_caller;

  IF NOT COALESCE(v_is_super, false) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Permission denied. Super Admin role required.');
  END IF;

  IF p_message IS NULL OR trim(p_message) = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Feedback message cannot be empty.');
  END IF;

  SELECT * INTO v_biz FROM public.businesses WHERE id = p_business_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Business listing not found.');
  END IF;

  -- Store in permanent feedback table
  INSERT INTO public.business_feedback (
    business_id,
    author_id,
    feedback_type,
    message
  ) VALUES (
    p_business_id,
    v_caller,
    'FEEDBACK',
    trim(p_message)
  );

  -- Keep latest review notes in businesses
  UPDATE public.businesses
  SET 
    review_notes = trim(p_message),
    updated_at = now()
  WHERE id = p_business_id;

  -- Notify listing creator
  IF v_biz.created_by IS NOT NULL THEN
    INSERT INTO public.notifications (
      recipient_admin_id,
      business_id,
      title,
      message,
      notification_type
    ) VALUES (
      v_biz.created_by,
      p_business_id,
      'Feedback on ' || v_biz.name,
      trim(p_message),
      'BUSINESS_FEEDBACK'
    );
  END IF;

  -- Log in activity_logs
  INSERT INTO public.activity_logs (
    business_id,
    performed_by,
    action_type,
    description,
    metadata
  ) VALUES (
    p_business_id,
    v_caller,
    'FEEDBACK_SENT',
    'Sent review feedback for ' || v_biz.name,
    jsonb_build_object(
      'business_name', v_biz.name,
      'message', trim(p_message),
      'sent_by_name', v_caller_name
    )
  );

  RETURN jsonb_build_object('success', true, 'business_id', p_business_id);
END;
$$;
