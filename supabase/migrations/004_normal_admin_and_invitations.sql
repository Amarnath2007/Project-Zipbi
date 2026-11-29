-- ==============================================================================
-- ZIPBI NORMAL ADMIN WORKSPACE & INVITATIONS MIGRATION
-- operating city: Coimbatore, Tamil Nadu
-- ==============================================================================

-- 1. UPDATE ADMIN STATUS ENUM & COLUMNS
DO $$ BEGIN
  ALTER TYPE public.admin_status ADD VALUE IF NOT EXISTS 'pending';
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TYPE public.admin_status ADD VALUE IF NOT EXISTS 'deactivated';
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

ALTER TABLE public.admins 
ADD COLUMN IF NOT EXISTS invited_by UUID REFERENCES public.admins(id),
ADD COLUMN IF NOT EXISTS invited_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS invitation_accepted_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS deactivated_at TIMESTAMPTZ;

-- 2. NOTIFICATIONS TABLE
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  recipient_admin_id UUID NOT NULL REFERENCES public.admins(id) ON DELETE CASCADE,
  business_id UUID REFERENCES public.businesses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  notification_type TEXT NOT NULL DEFAULT 'SYSTEM', -- 'BUSINESS_PUBLISHED', 'CHANGES_REQUESTED', 'BUSINESS_REOPENED', 'SYSTEM'
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient 
ON public.notifications(recipient_admin_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_unread 
ON public.notifications(recipient_admin_id) 
WHERE read_at IS NULL;

-- 3. RLS POLICIES FOR NOTIFICATIONS
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can view own notifications" ON public.notifications;
CREATE POLICY "Admins can view own notifications"
  ON public.notifications FOR SELECT
  TO authenticated
  USING (
    recipient_admin_id = auth.uid() OR 
    EXISTS (SELECT 1 FROM public.admins WHERE id = auth.uid() AND role = 'SUPER_ADMIN')
  );

DROP POLICY IF EXISTS "Admins can update own notifications" ON public.notifications;
CREATE POLICY "Admins can update own notifications"
  ON public.notifications FOR UPDATE
  TO authenticated
  USING (recipient_admin_id = auth.uid())
  WITH CHECK (recipient_admin_id = auth.uid());

DROP POLICY IF EXISTS "System can insert notifications" ON public.notifications;
CREATE POLICY "System can insert notifications"
  ON public.notifications FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- 4. AUTOMATIC NOTIFICATION TRIGGER ON BUSINESS STATUS CHANGES
CREATE OR REPLACE FUNCTION public.trg_business_status_notification()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- 1. Notification when business is approved/published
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

  -- 2. Notification when changes are requested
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

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_business_notification ON public.businesses;
CREATE TRIGGER trg_business_notification
AFTER UPDATE OF status ON public.businesses
FOR EACH ROW
EXECUTE FUNCTION public.trg_business_status_notification();

-- 5. RPC FUNCTION: GET NORMAL ADMIN STATS & MONTHLY POSITION
CREATE OR REPLACE FUNCTION public.get_normal_admin_stats(target_admin_id UUID)
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_published INT;
  v_submitted INT;
  v_draft INT;
  v_rank INT := 0;
  v_result json;
BEGIN
  -- Submissions counts for this admin
  SELECT count(*) INTO v_published
  FROM public.businesses
  WHERE created_by = target_admin_id AND status = 'published' AND is_archived = false;

  SELECT count(*) INTO v_submitted
  FROM public.businesses
  WHERE created_by = target_admin_id AND status = 'submitted' AND is_archived = false;

  SELECT count(*) INTO v_draft
  FROM public.businesses
  WHERE created_by = target_admin_id AND status = 'draft' AND is_archived = false;

  -- Calculate monthly rank among all admins
  WITH monthly_contributions AS (
    SELECT 
      created_by,
      count(*) as approved_count,
      DENSE_RANK() OVER (ORDER BY count(*) DESC) as pos
    FROM public.businesses
    WHERE status = 'published' AND is_archived = false
      AND created_at >= date_trunc('month', now())
    GROUP BY created_by
  )
  SELECT COALESCE(pos, 0) INTO v_rank
  FROM monthly_contributions
  WHERE created_by = target_admin_id;

  IF v_rank = 0 AND v_published > 0 THEN
    v_rank := 1;
  END IF;

  SELECT json_build_object(
    'published', v_published,
    'under_review', v_submitted,
    'drafts', v_draft,
    'monthly_position', CASE WHEN v_rank > 0 THEN v_rank ELSE 4 END,
    'total_published_all_time', v_published
  ) INTO v_result;

  RETURN v_result;
END;
$$;

-- 6. RPC FUNCTION: SECURE SUBMIT FOR REVIEW
CREATE OR REPLACE FUNCTION public.submit_business(p_business_id UUID)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_biz public.businesses%ROWTYPE;
  v_caller UUID := auth.uid();
  v_is_super BOOLEAN := false;
BEGIN
  SELECT * INTO v_biz FROM public.businesses WHERE id = p_business_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Business listing not found.';
  END IF;

  SELECT (role = 'SUPER_ADMIN') INTO v_is_super FROM public.admins WHERE id = v_caller;

  -- Ensure caller is owner or Super Admin
  IF v_biz.created_by != v_caller AND NOT COALESCE(v_is_super, false) THEN
    RAISE EXCEPTION 'Permission denied. You can only submit your own business listings.';
  END IF;

  -- Ensure state is draft
  IF v_biz.status != 'draft' THEN
    RAISE EXCEPTION 'Only drafts can be submitted for review. Current status is %', v_biz.status;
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
    json_build_object('business_name', v_biz.name, 'locality', v_biz.locality)
  );

  RETURN json_build_object('success', true, 'status', 'submitted');
END;
$$;
