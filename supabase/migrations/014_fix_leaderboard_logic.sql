-- ============================================================================
-- Migration 014: Fix Leaderboard Logic & Accurate Contribution Rankings
-- ============================================================================

-- Function 1: get_top_contributors(period TEXT)
CREATE OR REPLACE FUNCTION public.get_top_contributors(period TEXT DEFAULT 'month')
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_threshold TIMESTAMPTZ;
  v_result jsonb;
BEGIN
  IF period = 'week' THEN
    v_threshold := date_trunc('week', now());
  ELSIF period = 'month' THEN
    v_threshold := date_trunc('month', now());
  ELSE
    v_threshold := NULL;
  END IF;

  WITH qualifying_counts AS (
    SELECT 
      b.created_by AS admin_id,
      count(*)::int AS approved_count
    FROM public.businesses b
    WHERE b.status = 'published'
      AND b.is_archived = false
      AND (v_threshold IS NULL OR COALESCE(b.approved_at, b.created_at) >= v_threshold)
    GROUP BY b.created_by
    HAVING count(*) > 0
  ),
  ranked AS (
    SELECT 
      q.admin_id,
      COALESCE(a.full_name, 'Admin') AS admin_name,
      COALESCE(a.email, '') AS email,
      a.avatar_url,
      q.approved_count,
      RANK() OVER (ORDER BY q.approved_count DESC) AS rank
    FROM qualifying_counts q
    JOIN public.admins a ON a.id = q.admin_id
  )
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'rank', r.rank,
      'admin_id', r.admin_id,
      'admin_name', r.admin_name,
      'email', r.email,
      'avatar_url', r.avatar_url,
      'approved_count', r.approved_count
    ) ORDER BY r.rank, r.approved_count DESC
  ), '[]'::jsonb) INTO v_result
  FROM ranked r;

  RETURN v_result;
END;
$$;

-- Function 2: get_normal_admin_stats(target_admin_id UUID)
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
  v_monthly_count INT;
  v_rank INT := NULL;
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

  -- Monthly approved count
  SELECT count(*) INTO v_monthly_count
  FROM public.businesses
  WHERE created_by = target_admin_id 
    AND status = 'published' 
    AND is_archived = false
    AND COALESCE(approved_at, created_at) >= date_trunc('month', now());

  -- Calculate monthly rank strictly among qualifying admins who published > 0 businesses this month
  IF v_monthly_count > 0 THEN
    WITH monthly_contributions AS (
      SELECT 
        created_by,
        count(*) as approved_count,
        RANK() OVER (ORDER BY count(*) DESC) as pos
      FROM public.businesses
      WHERE status = 'published' AND is_archived = false
        AND COALESCE(approved_at, created_at) >= date_trunc('month', now())
      GROUP BY created_by
      HAVING count(*) > 0
    )
    SELECT pos INTO v_rank
    FROM monthly_contributions
    WHERE created_by = target_admin_id;
  ELSE
    -- Do not assign ranks to admins with zero contributions!
    v_rank := NULL;
  END IF;

  SELECT json_build_object(
    'published', v_published,
    'under_review', v_submitted,
    'drafts', v_draft,
    'monthly_position', v_rank,
    'total_published_all_time', v_published
  ) INTO v_result;

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_top_contributors(TEXT) TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.get_normal_admin_stats(UUID) TO authenticated, anon;
