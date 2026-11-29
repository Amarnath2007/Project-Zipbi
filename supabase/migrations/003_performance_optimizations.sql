-- ==============================================================================
-- ZIPBI PERFORMANCE OPTIMIZATIONS MIGRATION
-- High-Performance Composite Indexes, Dashboard Aggregation RPC, and Status Counts
-- ==============================================================================

-- 1. COMPOSITE INDEXES FOR FAST FILTERING AND SORTING
CREATE INDEX IF NOT EXISTS idx_businesses_status_archived 
ON public.businesses(status, is_archived);

CREATE INDEX IF NOT EXISTS idx_businesses_created_by_status 
ON public.businesses(created_by, status);

CREATE INDEX IF NOT EXISTS idx_businesses_locality_status 
ON public.businesses(locality, status);

CREATE INDEX IF NOT EXISTS idx_businesses_category_status 
ON public.businesses(category, status);

-- Partial index specifically for fast Review Queue retrieval
CREATE INDEX IF NOT EXISTS idx_businesses_pending_reviews 
ON public.businesses(submitted_at DESC) 
WHERE status = 'submitted' AND is_archived = false;

CREATE INDEX IF NOT EXISTS idx_activity_logs_perf_desc 
ON public.activity_logs(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_menu_items_perf 
ON public.menu_items(business_id, category_id, display_order);

-- 2. DASHBOARD AGGREGATE METRICS RPC
-- Consolidates 6 individual round trips into a single instantaneous call
CREATE OR REPLACE FUNCTION public.get_admin_dashboard_stats()
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result json;
BEGIN
  SELECT json_build_object(
    'total_businesses', (SELECT count(*) FROM public.businesses),
    'published_businesses', (SELECT count(*) FROM public.businesses WHERE status = 'published' AND is_archived = false),
    'pending_reviews', (SELECT count(*) FROM public.businesses WHERE status = 'submitted' AND is_archived = false),
    'draft_businesses', (SELECT count(*) FROM public.businesses WHERE status = 'draft' AND is_archived = false),
    'archived_businesses', (SELECT count(*) FROM public.businesses WHERE is_archived = true OR status = 'archived'),
    'active_admins', (SELECT count(*) FROM public.admins WHERE status = 'active')
  ) INTO result;
  RETURN result;
END;
$$;

-- 3. STATUS COUNTS RPC FOR BUSINESSES DIRECTORY
-- Replaces fetching 1000 records on every search/filter change with a sub-5ms aggregate
CREATE OR REPLACE FUNCTION public.get_business_status_counts()
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result json;
BEGIN
  SELECT json_build_object(
    'all', (SELECT count(*) FROM public.businesses WHERE is_archived = false),
    'published', (SELECT count(*) FROM public.businesses WHERE status = 'published' AND is_archived = false),
    'submitted', (SELECT count(*) FROM public.businesses WHERE status = 'submitted' AND is_archived = false),
    'draft', (SELECT count(*) FROM public.businesses WHERE status = 'draft' AND is_archived = false),
    'archived', (SELECT count(*) FROM public.businesses WHERE is_archived = true OR status = 'archived')
  ) INTO result;
  RETURN result;
END;
$$;
