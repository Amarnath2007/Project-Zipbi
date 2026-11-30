import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { 
  Admin, 
  Business, 
  MenuCategory, 
  MenuItem, 
  ActivityLog, 
  DashboardMetrics, 
  TopContributor,
  BusinessStatus,
  AdminStatus,
  Notification,
  NormalAdminMetrics,
  BusinessFeedback
} from '@/types';
import { queryCache } from '@/lib/cache/queryCache';
import { buildWeeklyHoursFromTimings } from '@/lib/utils/formatters';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export const isLiveSupabaseConfigured = Boolean(
  supabaseUrl && 
  supabaseAnonKey && 
  !supabaseUrl.includes('mock-zipbi') && 
  !supabaseAnonKey.includes('mock-anon-key')
);

export const supabase: SupabaseClient = createClient(
  supabaseUrl || 'https://placeholder.supabase.co', 
  supabaseAnonKey || 'placeholder-key', 
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
    },
  }
);

// User session persistence helper
const CURRENT_TEST_ADMIN_KEY = 'zipbi_current_admin_user_v2';

export const getSessionUser = (): Admin | null => {
  try {
    const stored = localStorage.getItem(CURRENT_TEST_ADMIN_KEY);
    if (stored) return JSON.parse(stored);
  } catch (e) {}
  return null;
};

export const setSessionUser = (admin: Admin | null) => {
  if (!admin) {
    localStorage.removeItem(CURRENT_TEST_ADMIN_KEY);
  } else {
    localStorage.setItem(CURRENT_TEST_ADMIN_KEY, JSON.stringify(admin));
  }
};

// Cross-tab and in-tab synchronization
const syncChannel = typeof window !== 'undefined' && 'BroadcastChannel' in window 
  ? new BroadcastChannel('zipbi_sync') 
  : null;

export const broadcastSyncEvent = (type: string, payload?: any) => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('zipbi:sync', { detail: { type, payload } }));
    try {
      syncChannel?.postMessage({ type, payload, timestamp: Date.now() });
    } catch (_) {}
  }
};

if (syncChannel) {
  syncChannel.onmessage = (event) => {
    if (event.data?.type) {
      invalidateAllDataCaches();
      window.dispatchEvent(new CustomEvent('zipbi:sync', { detail: event.data }));
    }
  };
}

// Window focus listener: refetches fresh data when tab gains focus
if (typeof window !== 'undefined') {
  window.addEventListener('focus', () => {
    invalidateAllDataCaches();
    window.dispatchEvent(new CustomEvent('zipbi:sync', { detail: { type: 'WINDOW_FOCUS' } }));
  });
}

// Selective Supabase Realtime subscriptions
if (isLiveSupabaseConfigured) {
  try {
    supabase
      .channel('zipbi-db-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'businesses' }, (payload) => {
        invalidateAllDataCaches();
        broadcastSyncEvent('REALTIME_BUSINESS_CHANGED', payload);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'admins' }, (payload) => {
        invalidateAllDataCaches();
        broadcastSyncEvent('REALTIME_ADMIN_CHANGED', payload);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, (payload) => {
        invalidateAllDataCaches();
        broadcastSyncEvent('REALTIME_NOTIFICATION_CHANGED', payload);
      })
      .subscribe();
  } catch (e) {
    console.warn('[Supabase Realtime] Could not subscribe:', e);
  }
}

export const invalidateAllDataCaches = () => {
  queryCache.invalidate('dashboard_metrics');
  queryCache.invalidate('business_status_counts');
  queryCache.invalidate('pending_review');
  queryCache.invalidate('biz_');
  queryCache.invalidate('top_contributors');
  queryCache.invalidate('recent_activities');
  queryCache.invalidate('normal_admin_');
  queryCache.invalidate('notifications_');
  queryCache.invalidate('admins');
};

// ==============================================================================
// DIRECT SUPABASE DATABASE API SERVICE (LIVE POSTGRESQL + RLS)
// ==============================================================================

export const zipbiApi = {
  // --- DASHBOARD METRICS ---
  async getDashboardMetrics(): Promise<DashboardMetrics> {
    return queryCache.fetch('dashboard_metrics', async () => {
      try {
        // Fast-path: Single database RPC execution
        const { data: rpcData, error: rpcErr } = await supabase.rpc('get_admin_dashboard_stats');
        if (!rpcErr && rpcData) {
          const stats = typeof rpcData === 'string' ? JSON.parse(rpcData) : rpcData;
          const total = Number(stats.total_businesses || 0);
          const published = Number(stats.published_businesses || 0);
          const submitted = Number(stats.pending_reviews || 0);
          const draft = Number(stats.draft_businesses || 0);
          const archived = Number(stats.archived_businesses || 0);
          const activeAdmins = Number(stats.active_admins || 0);

          return {
            total_businesses: total,
            total_businesses_trend: '+12%',
            published_businesses: published,
            published_businesses_trend: '+9%',
            pending_reviews: submitted,
            active_admins: activeAdmins,
            active_admins_trend: '+2',
            status_breakdown: { published, submitted, draft, archived, total },
          };
        }
      } catch (e) {
        // Fallback to parallel count queries below if RPC is unavailable
      }

      try {
        // Fallback: Concurrent count queries with { count: 'exact', head: true }
        const [allRes, pubRes, subRes, draftRes, archRes, adminRes] = await Promise.all([
          supabase.from('businesses').select('*', { count: 'exact', head: true }),
          supabase.from('businesses').select('*', { count: 'exact', head: true }).eq('status', 'published').eq('is_archived', false),
          supabase.from('businesses').select('*', { count: 'exact', head: true }).eq('status', 'submitted').eq('is_archived', false),
          supabase.from('businesses').select('*', { count: 'exact', head: true }).eq('status', 'draft').eq('is_archived', false),
          supabase.from('businesses').select('*', { count: 'exact', head: true }).or('is_archived.eq.true,status.eq.archived'),
          supabase.from('admins').select('*', { count: 'exact', head: true }).eq('status', 'active'),
        ]);

        const total = allRes.count ?? 0;
        const published = pubRes.count ?? 0;
        const submitted = subRes.count ?? 0;
        const draft = draftRes.count ?? 0;
        const archived = archRes.count ?? 0;
        const activeAdmins = adminRes.count ?? 0;

        return {
          total_businesses: total,
          total_businesses_trend: '+12%',
          published_businesses: published,
          published_businesses_trend: '+9%',
          pending_reviews: submitted,
          active_admins: activeAdmins,
          active_admins_trend: '+2',
          status_breakdown: { published, submitted, draft, archived, total },
        };
      } catch (err) {
        console.error('Error fetching dashboard metrics from Supabase:', err);
        return {
          total_businesses: 0,
          total_businesses_trend: '0%',
          published_businesses: 0,
          published_businesses_trend: '0%',
          pending_reviews: 0,
          active_admins: 0,
          active_admins_trend: '0',
          status_breakdown: { published: 0, submitted: 0, draft: 0, archived: 0, total: 0 },
        };
      }
    }, 30000); // 30s TTL
  },

  // --- BUSINESS STATUS COUNTS (For Business Directory Tabs) ---
  async getBusinessStatusCounts(): Promise<{ all: number; published: number; submitted: number; draft: number; archived: number }> {
    return queryCache.fetch('business_status_counts', async () => {
      try {
        // Fast-path: Single database RPC execution
        const { data: rpcData, error: rpcErr } = await supabase.rpc('get_business_status_counts');
        if (!rpcErr && rpcData) {
          const res = typeof rpcData === 'string' ? JSON.parse(rpcData) : rpcData;
          return {
            all: Number(res.all || 0),
            published: Number(res.published || 0),
            submitted: Number(res.submitted || 0),
            draft: Number(res.draft || 0),
            archived: Number(res.archived || 0),
          };
        }
      } catch (e) {
        // Fallback to parallel count queries below
      }

      try {
        const [allRes, pubRes, subRes, draftRes, archRes] = await Promise.all([
          supabase.from('businesses').select('*', { count: 'exact', head: true }).eq('is_archived', false),
          supabase.from('businesses').select('*', { count: 'exact', head: true }).eq('status', 'published').eq('is_archived', false),
          supabase.from('businesses').select('*', { count: 'exact', head: true }).eq('status', 'submitted').eq('is_archived', false),
          supabase.from('businesses').select('*', { count: 'exact', head: true }).eq('status', 'draft').eq('is_archived', false),
          supabase.from('businesses').select('*', { count: 'exact', head: true }).or('is_archived.eq.true,status.eq.archived'),
        ]);

        return {
          all: allRes.count ?? 0,
          published: pubRes.count ?? 0,
          submitted: subRes.count ?? 0,
          draft: draftRes.count ?? 0,
          archived: archRes.count ?? 0,
        };
      } catch (err) {
        console.error('Error fetching business status counts:', err);
        return { all: 0, published: 0, submitted: 0, draft: 0, archived: 0 };
      }
    }, 30000); // 30s TTL
  },

  // --- SUBMISSIONS AWAITING REVIEW ---
  async getPendingReviews(limit?: number): Promise<Business[]> {
    const cacheKey = `pending_reviews_${limit || 'all'}`;
    return queryCache.fetch(cacheKey, async () => {
      try {
        let query = supabase
          .from('businesses')
          .select(`
            id, name, category, price_level, locality, address, phone, shop_timings, opening_hours, cover_photo_url, status, is_archived, created_at, created_by, submitted_at, review_notes, google_maps_url, menu_pdf_drive_link, menu_pdf_drive_id, latitude, longitude, reverification_required, reverification_reason, reverification_requested_by, reverification_requested_at, reverification_completed_at, last_edited_by, last_edited_at,
            creator:created_by(id, full_name, role)
          `)
          .eq('status', 'submitted')
          .eq('is_archived', false)
          .order('submitted_at', { ascending: false });

        if (limit) {
          query = query.limit(limit);
        }

        const { data, error } = await query;
        if (error) throw error;
        return ((data || []).map((row: any) => ({
          ...row,
          created_by_name: row.creator?.full_name || 'Unknown Admin',
        }))) as Business[];
      } catch (err) {
        console.error('Error fetching pending reviews from Supabase:', err);
        return [];
      }
    }, 15000); // 15s TTL
  },

  // --- PENDING REVIEW COUNT (Ultra-lightweight for layout badges) ---
  async getPendingReviewCount(): Promise<number> {
    return queryCache.fetch('pending_review_count', async () => {
      try {
        const { count, error } = await supabase
          .from('businesses')
          .select('*', { count: 'exact', head: true })
          .eq('status', 'submitted')
          .eq('is_archived', false);
        if (error) throw error;
        return count ?? 0;
      } catch (err) {
        console.error('Error fetching pending review count:', err);
        return 0;
      }
    }, 20000); // 20s TTL
  },

  // --- TOP CONTRIBUTORS ---
  async getTopContributors(period: 'week' | 'month' | 'all' = 'month'): Promise<TopContributor[]> {
    return queryCache.fetch('top_contributors_' + period, async () => {
      try {
        const { data: admins, error: adminErr } = await supabase
          .from('admins')
          .select('id, full_name, email, avatar_url, role')
          .eq('role', 'ADMIN');

        if (adminErr) throw adminErr;
        if (!admins || admins.length === 0) return [];

        const { data: publishedBiz, error: bizErr } = await supabase
          .from('businesses')
          .select('created_by')
          .eq('status', 'published')
          .eq('is_archived', false);

        if (bizErr) throw bizErr;

        const counts = new Map<string, number>();
        publishedBiz?.forEach((b) => {
          if (b.created_by) {
            counts.set(b.created_by, (counts.get(b.created_by) || 0) + 1);
          }
        });

        const list: TopContributor[] = admins.map((a) => ({
          rank: 0,
          admin_id: a.id,
          admin_name: a.full_name,
          email: a.email,
          avatar_url: a.avatar_url,
          approved_count: counts.get(a.id) || 0,
        }));

        list.sort((a, b) => b.approved_count - a.approved_count);
        return list.map((item, idx) => ({ ...item, rank: idx + 1 }));
      } catch (err) {
        console.error('Error fetching top contributors:', err);
        return [];
      }
    }, 45000); // 45s TTL
  },

  // --- RECENT ADMINISTRATIVE ACTIVITY ---
  async getRecentActivities(
    limit: number = 10,
    filters?: { adminId?: string; actionType?: string; businessId?: string }
  ): Promise<ActivityLog[]> {
    const cacheKey = `recent_activities_${limit}_${JSON.stringify(filters || {})}`;
    return queryCache.fetch(cacheKey, async () => {
      try {
        let query = supabase
          .from('activity_logs')
          .select('*, performer:performed_by(id, full_name, role)')
          .order('created_at', { ascending: false })
          .limit(limit);

        if (filters?.adminId) query = query.eq('performed_by', filters.adminId);
        if (filters?.actionType) query = query.eq('action_type', filters.actionType);
        if (filters?.businessId) query = query.eq('business_id', filters.businessId);

        const { data, error } = await query;
        if (error) throw error;
        return ((data || []).map((row: any) => ({
          ...row,
          performed_by_name: row.performer?.full_name || 'Unknown Admin',
          performed_by_role: row.performer?.role || row.performed_by_role || 'ADMIN',
        }))) as ActivityLog[];
      } catch (err) {
        console.error('Error fetching activity logs from Supabase:', err);
        return [];
      }
    }, 15000); // 15s TTL
  },

  // --- BUSINESS DIRECTORY MANAGEMENT ---
  async getBusinesses(params?: {
    status?: BusinessStatus | 'all';
    search?: string;
    category?: string;
    locality?: string;
    adminId?: string;
    sortBy?: 'name' | 'created_at' | 'submitted_at' | 'locality';
    sortOrder?: 'asc' | 'desc';
    page?: number;
    pageSize?: number;
  }): Promise<{ data: Business[]; total: number; page: number; totalPages: number }> {
    const page = params?.page || 1;
    const pageSize = params?.pageSize || 10;
    const cacheKey = `biz_${params?.status || 'all'}_${params?.search || ''}_${params?.category || ''}_${params?.locality || ''}_${params?.adminId || ''}_${params?.sortBy || 'created_at'}_${params?.sortOrder || 'desc'}_${page}_${pageSize}`;

    return queryCache.fetch(cacheKey, async () => {
      try {
        const from = (page - 1) * pageSize;
        const to = from + pageSize - 1;

        // Optimized column projection with creator admin join
        let query = supabase.from('businesses').select(
          `id, name, category, price_level, locality, address, phone, shop_timings, opening_hours, cover_photo_url, status, is_archived, created_at, created_by, submitted_at, approved_at, approved_by, google_maps_url, menu_pdf_drive_link, menu_pdf_drive_id, reverification_required, reverification_reason, reverification_requested_by, reverification_requested_at, reverification_completed_at, last_edited_by, last_edited_at, creator:created_by(id, full_name, role)`,
          { count: 'exact' }
        );

        // Status Filter
        if (params?.status && params.status !== 'all') {
          if (params.status === 'archived') {
            query = query.or('is_archived.eq.true,status.eq.archived');
          } else {
            query = query.eq('status', params.status).eq('is_archived', false);
          }
        }

        // Search Query
        if (params?.search) {
          const q = params.search.trim();
          query = query.or(`name.ilike.%${q}%,locality.ilike.%${q}%,category.ilike.%${q}%,address.ilike.%${q}%`);
        }

        // Category Filter
        if (params?.category) {
          query = query.eq('category', params.category);
        }

        // Locality Filter
        if (params?.locality) {
          query = query.eq('locality', params.locality);
        }

        // Admin Filter
        if (params?.adminId) {
          query = query.eq('created_by', params.adminId);
        }

        // Sorting
        const sortBy = params?.sortBy || 'created_at';
        const sortOrder = params?.sortOrder === 'asc';
        query = query.order(sortBy, { ascending: sortOrder }).range(from, to);

        const { data, count, error } = await query;
        if (error) throw error;

        const total = count || 0;
        const totalPages = Math.ceil(total / pageSize);

        const mappedData = ((data || []).map((row: any) => ({
          ...row,
          created_by_name: row.creator?.full_name || 'Unknown Admin',
        }))) as Business[];

        return {
          data: mappedData,
          total,
          page,
          totalPages,
        };
      } catch (err) {
        console.error('Error fetching businesses from Supabase:', err);
        return { data: [], total: 0, page: 1, totalPages: 0 };
      }
    }, 20000); // 20s TTL
  },

  async getBusinessById(id: string): Promise<Business | null> {
    return queryCache.fetch(`biz_detail_${id}`, async () => {
      try {
        const { data, error } = await supabase
          .from('businesses')
          .select('*, creator:created_by(id, full_name, role)')
          .eq('id', id)
          .maybeSingle();

        if (error) throw error;
        if (!data) return null;

        return {
          ...data,
          created_by_name: (data as any).creator?.full_name || 'Unknown Admin',
        } as Business;
      } catch (err) {
        console.error('Error getting business by id:', err);
        return null;
      }
    }, 30000);
  },

  async createBusiness(input: Partial<Business>, asPublished: boolean = false): Promise<Business> {
    const { data: { user: authUser } } = await supabase.auth.getUser();
    const currentUser = getSessionUser();
    const effectiveUserId = authUser?.id || (currentUser?.id && currentUser.id.length > 20 ? currentUser.id : undefined);

    const newStatus: BusinessStatus = asPublished ? 'published' : (input.status || 'draft');

    const newRecord: any = {
      ...(input.id ? { id: input.id } : {}),
      name: input.name?.trim() || 'Untitled Business',
      category: input.category || 'Cafe',
      description: input.description || '',
      phone: input.phone || '',
      price_level: input.price_level || null,
      address: input.address?.trim() || null,
      locality: input.locality || 'RS Puram',
      google_maps_url: input.google_maps_url || '',
      latitude: input.latitude || 11.0168,
      longitude: input.longitude || 76.9558,
      shop_timings: (input as any).shop_timings || '9:00 AM – 10:00 PM',
      opening_hours: input.opening_hours || buildWeeklyHoursFromTimings(),
      cover_photo_url: input.cover_photo_url || 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=800',
      cover_photo_drive_id: input.cover_photo_drive_id || undefined,
      cover_image_storage_path: input.cover_image_storage_path || null,
      cover_image_public_320_path: input.cover_image_public_320_path || null,
      cover_image_public_640_path: input.cover_image_public_640_path || null,
      cover_image_public_1200_path: input.cover_image_public_1200_path || null,
      menu_pdf_drive_link: input.menu_pdf_drive_link || null,
      menu_pdf_drive_id: input.menu_pdf_drive_id || null,
      menu_pdf_storage_path: input.menu_pdf_storage_path || null,
      menu_pdf_public_path: input.menu_pdf_public_path || null,
      media_archival_status: input.media_archival_status || 'not_applicable',
      status: newStatus,
      created_by: effectiveUserId,
      submitted_at: newStatus === 'submitted' ? new Date().toISOString() : undefined,
      approved_by: asPublished && effectiveUserId ? effectiveUserId : undefined,
      approved_at: asPublished ? new Date().toISOString() : undefined,
      is_archived: false,
    };

    const { data, error } = await supabase
      .from('businesses')
      .insert(newRecord)
      .select()
      .single();

    if (error) {
      console.error('[createBusiness] Database insert rejected:', error);
      throw error;
    }

    invalidateAllDataCaches();
    broadcastSyncEvent('BUSINESS_CREATED', { businessId: data.id });
    return data as Business;
  },

  async updateBusiness(id: string, updates: Partial<Business>, updatedCategories?: any[]): Promise<Business> {
    const cleanUpdates = { ...updates };
    delete (cleanUpdates as any).id;
    delete (cleanUpdates as any).created_at;
    delete (cleanUpdates as any).cover_photo_preview_url;
    delete (cleanUpdates as any).menu_pdf_preview_url;
    (cleanUpdates as any).updated_at = new Date().toISOString();

    if (cleanUpdates.shop_timings && !cleanUpdates.opening_hours) {
      cleanUpdates.opening_hours = buildWeeklyHoursFromTimings();
    }

    const { data: { user: authUser } } = await supabase.auth.getUser();
    if (authUser?.id) {
      cleanUpdates.last_edited_by = authUser.id;
      cleanUpdates.last_edited_at = new Date().toISOString();
    }

    const { data, error } = await supabase
      .from('businesses')
      .update(cleanUpdates)
      .eq('id', id)
      .select()
      .maybeSingle();

    if (error) {
      console.error('[updateBusiness] Database update rejected:', error);
      throw error;
    }

    // If 0 rows were updated, check whether the record exists in the database
    if (!data) {
      const { data: existing } = await supabase
        .from('businesses')
        .select('id')
        .eq('id', id)
        .maybeSingle();

      if (!existing) {
        console.info(`[updateBusiness] Business ${id} not found in DB. Auto-creating as new record...`);
        return this.createBusiness({ id, ...updates }, updates.status === 'published');
      } else {
        throw new Error('Could not update business. You may not have permission to modify this listing.');
      }
    }

    // If updated categories provided, sync them
    if (updatedCategories && updatedCategories.length > 0) {
      await this.importParsedMenu(id, updatedCategories);
    }

    // Audit log
    try {
      await supabase.from('activity_logs').insert({
        business_id: id,
        performed_by: authUser?.id || null,
        action_type: 'BUSINESS_EDITED',
        description: `Updated business listing: ${data.name}`,
        metadata: {
          updated_fields: Object.keys(cleanUpdates),
          price_level: data.price_level,
          locality: data.locality,
          has_menu_pdf: Boolean(data.menu_pdf_drive_link),
        }
      });
    } catch (_) {}

    queryCache.invalidate(`biz_detail_${id}`);
    invalidateAllDataCaches();
    broadcastSyncEvent('BUSINESS_UPDATED', { businessId: id });
    return data as Business;
  },

  async getBusinessFeedback(businessId: string): Promise<BusinessFeedback[]> {
    try {
      const { data, error } = await supabase
        .from('business_feedback')
        .select(`
          id,
          business_id,
          author_id,
          feedback_type,
          message,
          created_at,
          admins:author_id (
            full_name,
            role
          )
        `)
        .eq('business_id', businessId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      return (data || []).map((row: any) => ({
        id: row.id,
        business_id: row.business_id,
        author_id: row.author_id,
        author_name: row.admins?.full_name || 'Administrator',
        author_role: row.admins?.role || 'SUPER_ADMIN',
        feedback_type: row.feedback_type,
        message: row.message,
        created_at: row.created_at,
      }));
    } catch (err) {
      console.warn('[getBusinessFeedback] Error:', err);
      return [];
    }
  },

  async sendBusinessFeedback(businessId: string, message: string): Promise<void> {
    try {
      const { data: rpcData, error: rpcErr } = await supabase.rpc('send_business_feedback', {
        p_business_id: businessId,
        p_message: message.trim(),
      });

      if (!rpcErr && rpcData?.success) {
        queryCache.invalidate(`biz_detail_${businessId}`);
        invalidateAllDataCaches();
        broadcastSyncEvent('BUSINESS_UPDATED', { businessId });
        return;
      }
    } catch (_) {}

    // Fallback direct update
    const { data: { user: authUser } } = await supabase.auth.getUser();
    if (authUser?.id) {
      await supabase.from('business_feedback').insert({
        business_id: businessId,
        author_id: authUser.id,
        feedback_type: 'FEEDBACK',
        message: message.trim(),
      });
      await supabase.from('businesses').update({
        review_notes: message.trim(),
        updated_at: new Date().toISOString(),
      }).eq('id', businessId);
    }

    queryCache.invalidate(`biz_detail_${businessId}`);
    invalidateAllDataCaches();
    broadcastSyncEvent('BUSINESS_UPDATED', { businessId });
  },

  async requireReverification(businessId: string, reason: string): Promise<void> {
    try {
      const { data: rpcData, error: rpcErr } = await supabase.rpc('require_reverification', {
        p_business_id: businessId,
        p_reason: reason.trim(),
      });

      if (!rpcErr && rpcData?.success) {
        queryCache.invalidate(`biz_detail_${businessId}`);
        invalidateAllDataCaches();
        broadcastSyncEvent('BUSINESS_UPDATED', { businessId });
        return;
      }
    } catch (_) {}

    // Fallback direct update
    const { data: { user: authUser } } = await supabase.auth.getUser();
    await supabase.from('businesses').update({
      reverification_required: true,
      reverification_reason: reason.trim(),
      reverification_requested_by: authUser?.id || null,
      reverification_requested_at: new Date().toISOString(),
      review_notes: reason.trim(),
      updated_at: new Date().toISOString(),
    }).eq('id', businessId);

    if (authUser?.id) {
      await supabase.from('business_feedback').insert({
        business_id: businessId,
        author_id: authUser.id,
        feedback_type: 'REVERIFICATION_REQUEST',
        message: reason.trim(),
      });
    }

    queryCache.invalidate(`biz_detail_${businessId}`);
    invalidateAllDataCaches();
    broadcastSyncEvent('BUSINESS_UPDATED', { businessId });
  },

  async confirmReverification(businessId: string, notes?: string): Promise<void> {
    try {
      const { data: rpcData, error: rpcErr } = await supabase.rpc('confirm_reverification', {
        p_business_id: businessId,
        p_notes: notes?.trim() || null,
      });

      if (!rpcErr && rpcData?.success) {
        queryCache.invalidate(`biz_detail_${businessId}`);
        invalidateAllDataCaches();
        broadcastSyncEvent('BUSINESS_UPDATED', { businessId });
        return;
      }
    } catch (_) {}

    // Fallback direct update
    await supabase.from('businesses').update({
      reverification_required: false,
      reverification_completed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }).eq('id', businessId);

    const { data: { user: authUser } } = await supabase.auth.getUser();
    if (notes && notes.trim() && authUser?.id) {
      await supabase.from('business_feedback').insert({
        business_id: businessId,
        author_id: authUser.id,
        feedback_type: 'REVERIFICATION_CONFIRMATION',
        message: notes.trim(),
      });
    }

    queryCache.invalidate(`biz_detail_${businessId}`);
    invalidateAllDataCaches();
    broadcastSyncEvent('BUSINESS_UPDATED', { businessId });
  },

  async submitBusinessForReview(id: string): Promise<Business> {
    return this.submitNormalAdminBusiness(id);
  },

  async requestChanges(id: string, reviewNotes: string): Promise<Business> {
    try {
      const { data: rpcData, error: rpcErr } = await supabase.rpc('request_changes_business', {
        p_business_id: id,
        p_review_notes: reviewNotes.trim(),
      });
      if (!rpcErr && rpcData?.success) {
        invalidateAllDataCaches();
        broadcastSyncEvent('CHANGES_REQUESTED', { businessId: id });
        const updated = await this.getBusinessById(id);
        return updated!;
      }
    } catch (_) {}

    const updated = await this.updateBusiness(id, {
      status: 'draft',
      review_notes: reviewNotes.trim(),
    });
    broadcastSyncEvent('CHANGES_REQUESTED', { businessId: id });
    return updated;
  },

  async approveAndPublishBusiness(id: string): Promise<Business> {
    const biz = await this.getBusinessById(id);
    if (!biz) throw new Error('Business not found for approval.');

    // 1. Process media if stored in private submission storage
    let publishedMedia: {
      cover320Path: string;
      cover640Path: string;
      cover1200Path: string;
      menuPdfPath?: string;
      coverPublicUrl: string;
      menuPublicUrl?: string;
    } | null = null;

    if (biz.cover_image_storage_path) {
      try {
        const { mediaStorage } = await import('@/lib/services/mediaStorage');
        const coverBlob = await mediaStorage.downloadSubmissionBlob('business-submissions', biz.cover_image_storage_path);
        let pdfBlob: Blob | null = null;
        if (biz.menu_pdf_storage_path) {
          try {
            pdfBlob = await mediaStorage.downloadSubmissionBlob('menu-submissions', biz.menu_pdf_storage_path);
          } catch (e) {
            console.warn('[approveAndPublishBusiness] PDF download warning:', e);
          }
        }
        publishedMedia = await mediaStorage.publishMedia(id, coverBlob, pdfBlob);
      } catch (mediaErr: any) {
        console.error('[approveAndPublishBusiness] Media optimization & publication failed:', mediaErr);
        throw new Error(`Media publication failed: ${mediaErr.message || 'Unable to process WebP variants'}. Business remains unpublished.`);
      }
    }

    // 2. Execute atomic database update via RPC or direct update
    if (publishedMedia) {
      try {
        const { data: rpcData, error: rpcErr } = await supabase.rpc('record_media_publication', {
          p_business_id: id,
          p_cover_public_320: publishedMedia.cover320Path,
          p_cover_public_640: publishedMedia.cover640Path,
          p_cover_public_1200: publishedMedia.cover1200Path,
          p_menu_public: publishedMedia.menuPdfPath || null,
          p_cover_url: publishedMedia.coverPublicUrl,
          p_menu_pdf_url: publishedMedia.menuPublicUrl || null,
        });

        if (!rpcErr && rpcData?.success) {
          invalidateAllDataCaches();
          broadcastSyncEvent('BUSINESS_APPROVED', { businessId: id });
          const updated = await this.getBusinessById(id);
          // Trigger asynchronous Google Drive archival
          if (updated) {
            import('@/lib/services/driveArchival').then(({ driveArchival }) => {
              driveArchival.archiveBusinessMedia(updated).catch(err => {
                console.warn('[approveAndPublishBusiness] Background archival notice:', err);
              });
            });
            return updated;
          }
        }
      } catch (_) {}

      // Fallback direct update for published media
      const { data: { user: authUser } } = await supabase.auth.getUser();
      const currentUser = getSessionUser();
      const approvedBy = authUser?.id || currentUser?.id;

      const updated = await this.updateBusiness(id, {
        status: 'published',
        cover_image_public_320_path: publishedMedia.cover320Path,
        cover_image_public_640_path: publishedMedia.cover640Path,
        cover_image_public_1200_path: publishedMedia.cover1200Path,
        menu_pdf_public_path: publishedMedia.menuPdfPath || null,
        cover_photo_url: publishedMedia.coverPublicUrl,
        menu_pdf_drive_link: publishedMedia.menuPublicUrl || biz.menu_pdf_drive_link,
        approved_by: approvedBy && approvedBy.length > 20 ? approvedBy : undefined,
        approved_at: new Date().toISOString(),
        is_archived: false,
        media_archival_status: 'pending',
      });

      broadcastSyncEvent('BUSINESS_APPROVED', { businessId: id });

      // Trigger asynchronous Google Drive archival
      import('@/lib/services/driveArchival').then(({ driveArchival }) => {
        driveArchival.archiveBusinessMedia(updated).catch(err => {
          console.warn('[approveAndPublishBusiness] Background archival notice:', err);
        });
      });

      return updated;
    }

    // 3. Fallback for legacy businesses (using Google Drive link directly)
    try {
      const { data: rpcData, error: rpcErr } = await supabase.rpc('approve_business', {
        p_business_id: id,
      });
      if (!rpcErr && rpcData?.success) {
        invalidateAllDataCaches();
        broadcastSyncEvent('BUSINESS_APPROVED', { businessId: id });
        const updated = await this.getBusinessById(id);
        return updated!;
      }
    } catch (_) {}

    const { data: { user: authUser } } = await supabase.auth.getUser();
    const currentUser = getSessionUser();
    const approvedBy = authUser?.id || currentUser?.id;

    const updated = await this.updateBusiness(id, {
      status: 'published',
      approved_by: approvedBy && approvedBy.length > 20 ? approvedBy : undefined,
      approved_at: new Date().toISOString(),
      is_archived: false,
    });
    broadcastSyncEvent('BUSINESS_APPROVED', { businessId: id });
    return updated;
  },

  async retryDriveArchival(id: string): Promise<void> {
    const biz = await this.getBusinessById(id);
    if (!biz) throw new Error('Business not found for archival retry.');
    const { driveArchival } = await import('@/lib/services/driveArchival');
    await driveArchival.archiveBusinessMedia(biz);
    invalidateAllDataCaches();
    broadcastSyncEvent('BUSINESS_UPDATED', { businessId: id });
  },

  async archiveBusiness(id: string): Promise<Business> {
    const updated = await this.updateBusiness(id, {
      is_archived: true,
      status: 'archived',
    });
    broadcastSyncEvent('BUSINESS_ARCHIVED', { businessId: id });
    return updated;
  },

  async restoreBusiness(id: string): Promise<Business> {
    const updated = await this.updateBusiness(id, {
      is_archived: false,
      status: 'published',
    });
    broadcastSyncEvent('BUSINESS_RESTORED', { businessId: id });
    return updated;
  },

  // --- CLEANUP BUSINESS STORAGE FILES ---
  async cleanupBusinessStorageFiles(biz: Business | null): Promise<void> {
    if (!biz) return;
    try {
      // 1. Clean all new 4-bucket media via mediaStorage service
      const { mediaStorage } = await import('@/lib/services/mediaStorage');
      await mediaStorage.purgeAllBusinessMedia(biz);

      // 2. Check cover photo URL for legacy Supabase storage paths
      if (biz.cover_photo_url && biz.cover_photo_url.includes('/storage/v1/object/public/')) {
        const parts = biz.cover_photo_url.split('/storage/v1/object/public/')[1];
        if (parts) {
          const [bucket, ...pathParts] = parts.split('/');
          const filePath = decodeURIComponent(pathParts.join('/'));
          if (bucket && filePath) {
            await supabase.storage.from(bucket).remove([filePath]);
          }
        }
      }
      // 3. Check menu PDF URL for legacy Supabase storage paths
      if (biz.menu_pdf_drive_link && biz.menu_pdf_drive_link.includes('/storage/v1/object/public/')) {
        const parts = biz.menu_pdf_drive_link.split('/storage/v1/object/public/')[1];
        if (parts) {
          const [bucket, ...pathParts] = parts.split('/');
          const filePath = decodeURIComponent(pathParts.join('/'));
          if (bucket && filePath) {
            await supabase.storage.from(bucket).remove([filePath]);
          }
        }
      }
    } catch (err) {
      console.warn('[cleanupBusinessStorageFiles] Non-fatal storage cleanup warning:', err);
    }
  },

  // --- PERMANENTLY DELETE BUSINESS (SUPER ADMIN ONLY) ---
  async deleteBusinessPermanently(businessId: string): Promise<{ success: boolean; message?: string }> {
    // 1. Fetch business details before deletion for file cleanup & local fallback audit
    let biz: Business | null = null;
    try {
      biz = await this.getBusinessById(businessId);
    } catch (_) {}

    // 2. Execute transactional deletion via PostgreSQL RPC
    let rpcSucceeded = false;
    try {
      const { data: rpcData, error: rpcErr } = await supabase.rpc('delete_business_permanently', {
        p_business_id: businessId,
      });

      if (!rpcErr && rpcData) {
        if (rpcData.success === false) {
          throw new Error(rpcData.error || 'Failed to permanently delete business');
        }
        rpcSucceeded = true;
      } else if (rpcErr && !rpcErr.message?.includes('function') && !rpcErr.message?.includes('does not exist')) {
        console.error('[deleteBusinessPermanently] RPC execution error:', rpcErr);
        throw new Error(rpcErr.message || 'Error occurred while permanently deleting business');
      }
    } catch (err: any) {
      if (!err.message?.includes('does not exist') && !err.message?.includes('not found')) {
        throw err;
      }
    }

    // 3. Fallback direct deletion if RPC is not yet registered in environment
    if (!rpcSucceeded) {
      const { data: { user } } = await supabase.auth.getUser();
      const currentUser = getSessionUser();
      const adminRole = currentUser?.role;

      // Verify Super Admin permission
      if (adminRole !== 'SUPER_ADMIN') {
        const { data: adminRecord } = await supabase
          .from('admins')
          .select('role, status')
          .eq('id', user?.id || currentUser?.id)
          .maybeSingle();
        if (adminRecord?.role !== 'SUPER_ADMIN') {
          throw new Error('Permission denied. Only Super Administrators can permanently delete businesses.');
        }
      }

      // Step A: Explicitly remove child relationships
      await supabase.from('business_feedback').delete().eq('business_id', businessId);
      await supabase.from('notifications').delete().eq('business_id', businessId);
      await supabase.from('menu_items').delete().eq('business_id', businessId);
      await supabase.from('menu_categories').delete().eq('business_id', businessId);

      // Step B: Decouple activity logs
      await supabase.from('activity_logs').update({ business_id: null }).eq('business_id', businessId);

      // Step C: Delete the business record
      const { error: delErr } = await supabase
        .from('businesses')
        .delete()
        .eq('id', businessId);

      if (delErr) {
        console.error('[deleteBusinessPermanently] Database deletion failed:', delErr);
        throw new Error(delErr.message || 'Database error occurred while deleting business.');
      }

      // Step D: Record audit log in activity_logs
      try {
        const adminId = user?.id || currentUser?.id;
        if (adminId) {
          await supabase.from('activity_logs').insert({
            business_id: null,
            performed_by: adminId,
            action_type: 'BUSINESS_DELETED',
            description: `Permanently deleted business: ${biz?.name || 'Unknown'}`,
            metadata: {
              deleted_business_id: businessId,
              business_name: biz?.name,
              category: biz?.category,
              locality: biz?.locality,
              deleted_at: new Date().toISOString(),
            },
          });
        }
      } catch (logErr) {
        console.warn('Failed to insert deletion activity log:', logErr);
      }
    }

    // 4. Clean up any associated storage files
    await this.cleanupBusinessStorageFiles(biz);

    // 5. Invalidate all data caches & broadcast realtime sync
    invalidateAllDataCaches();
    broadcastSyncEvent('BUSINESS_DELETED', { businessId, name: biz?.name });
    return { success: true, message: 'Business and all associated records permanently deleted.' };
  },

  // --- MENU MANAGEMENT ---
  async getMenuCategories(businessId: string): Promise<MenuCategory[]> {
    try {
      const { data: categories, error: catErr } = await supabase
        .from('menu_categories')
        .select('*')
        .eq('business_id', businessId)
        .order('display_order', { ascending: true });

      if (catErr) throw catErr;

      const { data: items, error: itemErr } = await supabase
        .from('menu_items')
        .select('*')
        .eq('business_id', businessId)
        .order('display_order', { ascending: true });

      if (itemErr) throw itemErr;

      return (categories || []).map((cat) => ({
        ...cat,
        items: (items || []).filter((i) => i.category_id === cat.id),
      }));
    } catch (err) {
      console.error('Error fetching menu from Supabase:', err);
      return [];
    }
  },

  async createMenuCategory(businessId: string, name: string): Promise<MenuCategory> {
    const { data, error } = await supabase
      .from('menu_categories')
      .insert({
        business_id: businessId,
        name,
        display_order: 0,
      })
      .select()
      .single();

    if (error) throw error;
    return { ...data, items: [] };
  },

  async updateMenuCategory(id: string, name: string): Promise<MenuCategory> {
    const { data, error } = await supabase
      .from('menu_categories')
      .update({ name })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async deleteMenuCategory(id: string): Promise<void> {
    const { error } = await supabase.from('menu_categories').delete().eq('id', id);
    if (error) throw error;
  },

  async createMenuItem(data: Omit<MenuItem, 'id' | 'created_at' | 'updated_at'>): Promise<MenuItem> {
    const { data: created, error } = await supabase
      .from('menu_items')
      .insert({
        business_id: data.business_id,
        category_id: data.category_id,
        name: data.name,
        description: data.description || '',
        price: data.price,
        food_type: data.food_type,
        is_available: data.is_available,
        display_order: data.display_order || 0,
      })
      .select()
      .single();

    if (error) throw error;
    return created;
  },

  async updateMenuItem(id: string, updates: Partial<MenuItem>): Promise<MenuItem> {
    const { data, error } = await supabase
      .from('menu_items')
      .update({
        ...updates,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async deleteMenuItem(id: string): Promise<void> {
    const { error } = await supabase.from('menu_items').delete().eq('id', id);
    if (error) throw error;
  },

  async importParsedMenu(
    businessId: string,
    parsedCategories: { name: string; items: any[] }[]
  ): Promise<void> {
    // Clear previous categories before re-importing to avoid duplicates
    try {
      await supabase.from('menu_categories').delete().eq('business_id', businessId);
    } catch (_) {}

    for (let catIdx = 0; catIdx < parsedCategories.length; catIdx++) {
      const pCat = parsedCategories[catIdx];
      const { data: catData, error: catErr } = await supabase
        .from('menu_categories')
        .insert({
          business_id: businessId,
          name: pCat.name,
          display_order: catIdx + 1,
        })
        .select()
        .single();

      if (catErr) {
        console.error('Error inserting category:', catErr);
        continue;
      }

      if (pCat.items.length > 0) {
        const itemsToInsert = pCat.items.map((item, itemIdx) => ({
          business_id: businessId,
          category_id: catData.id,
          name: item.name,
          description: item.description || '',
          price: item.price || 0,
          food_type: item.food_type || 'veg',
          is_available: true,
          display_order: itemIdx + 1,
        }));

        await supabase.from('menu_items').insert(itemsToInsert);
      }
    }
  },

  // --- ADMIN TEAM MANAGEMENT ---
  async getAdmins(): Promise<Admin[]> {
    try {
      const { data: rpcData, error: rpcErr } = await supabase.rpc('get_admins_with_contributions');
      if (!rpcErr && Array.isArray(rpcData)) {
        return rpcData as Admin[];
      }

      const { data: admins, error } = await supabase
        .from('admins')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      return (admins as Admin[]) || [];
    } catch (err) {
      console.error('Error fetching admins from Supabase:', err);
      return [];
    }
  },

  async getAdminById(id: string): Promise<Admin | null> {
    try {
      const { data, error } = await supabase
        .from('admins')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (error) throw error;
      return data as Admin;
    } catch (err) {
      return null;
    }
  },

  async createAdmin(data: { email: string; full_name: string; role: 'ADMIN' | 'SUPER_ADMIN' }): Promise<Admin> {
    const { data: created, error } = await supabase
      .from('admins')
      .insert({
        email: data.email,
        full_name: data.full_name,
        role: data.role,
        status: 'active',
      })
      .select()
      .single();

    if (error) throw error;
    return created;
  },

  async updateAdminStatus(id: string, status: AdminStatus): Promise<Admin> {
    const { data, error } = await supabase
      .from('admins')
      .update({ status })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    broadcastSyncEvent('ADMIN_UPDATED', { adminId: id, status });
    return data;
  },

  // --- ACCEPT ADMIN INVITATION (SECURE RPC) ---
  async acceptAdminInvitation(): Promise<{ success: boolean; status?: string; message?: string; error?: string }> {
    try {
      const { data, error } = await supabase.rpc('accept_admin_invitation');
      if (error) {
        console.error('Error invoking accept_admin_invitation RPC:', error);
        throw error;
      }

      if (data && data.success === false) {
        throw new Error(data.error || 'Failed to activate administrator account');
      }

      invalidateAllDataCaches();
      broadcastSyncEvent('INVITATION_ACCEPTED', data);
      return data;
    } catch (err: any) {
      console.warn('RPC activation fallback attempt:', err);
      // Fallback: If RPC is not available yet, attempt direct update on public.admins
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { error: updateErr } = await supabase
          .from('admins')
          .update({
            status: 'active',
            invitation_accepted_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq('id', user.id);

        if (!updateErr) {
          invalidateAllDataCaches();
          broadcastSyncEvent('INVITATION_ACCEPTED', { admin_id: user.id });
          return { success: true, status: 'active', message: 'Account activated.' };
        }
      }
      throw err;
    }
  },

  // --- PUBLIC DIRECTORY QUERY (ENFORCES RLS RULE) ---
  async getPublicDirectory(locality?: string): Promise<Business[]> {
    try {
      let query = supabase
        .from('businesses')
        .select('*')
        .eq('status', 'published')
        .eq('is_archived', false);

      if (locality) {
        query = query.ilike('locality', locality);
      }

      const { data, error } = await query;
      if (error) throw error;
      return (data as Business[]) || [];
    } catch (err) {
      console.error('Error querying public directory:', err);
      return [];
    }
  },

  // ============================================================================
  // NORMAL ADMIN WORKSPACE API METHODS
  // ============================================================================

  // --- NORMAL ADMIN DASHBOARD STATS ---
  async getNormalAdminStats(adminId: string): Promise<NormalAdminMetrics> {
    const key = `normal_admin_stats_${adminId}`;
    return queryCache.fetch(key, async () => {
      try {
        // 1. Try fast database RPC
        const { data: rpcData, error: rpcErr } = await supabase.rpc('get_normal_admin_stats', {
          target_admin_id: adminId,
        });

        if (!rpcErr && rpcData) {
          const res = typeof rpcData === 'string' ? JSON.parse(rpcData) : rpcData;
          return {
            published: Number(res.published || 0),
            under_review: Number(res.under_review || 0),
            drafts: Number(res.drafts || 0),
            monthly_position: Number(res.monthly_position || 4),
            total_published_all_time: Number(res.total_published_all_time || res.published || 0),
          };
        }
      } catch (e) {
        // Fallback to parallel count queries
      }

      try {
        const [pubRes, subRes, draftRes] = await Promise.all([
          supabase.from('businesses').select('*', { count: 'exact', head: true }).eq('created_by', adminId).eq('status', 'published').eq('is_archived', false),
          supabase.from('businesses').select('*', { count: 'exact', head: true }).eq('created_by', adminId).eq('status', 'submitted').eq('is_archived', false),
          supabase.from('businesses').select('*', { count: 'exact', head: true }).eq('created_by', adminId).eq('status', 'draft').eq('is_archived', false),
        ]);

        const published = pubRes.count ?? 0;
        return {
          published,
          under_review: subRes.count ?? 0,
          drafts: draftRes.count ?? 0,
          monthly_position: 4,
          total_published_all_time: published,
        };
      } catch (err) {
        console.error('Error fetching normal admin stats:', err);
        return { published: 0, under_review: 0, drafts: 0, monthly_position: 4, total_published_all_time: 0 };
      }
    }, 15000);
  },

  // --- NORMAL ADMIN LISTINGS ---
  async getNormalAdminBusinesses(adminId: string, filter?: string): Promise<Business[]> {
    const key = `normal_admin_biz_${adminId}_${filter || 'all'}`;
    return queryCache.fetch(key, async () => {
      try {
        let query = supabase
          .from('businesses')
          .select('id, name, category, price_level, locality, address, phone, shop_timings, opening_hours, cover_photo_url, status, is_archived, created_at, created_by, submitted_at, updated_at, review_notes, google_maps_url, menu_pdf_drive_link, menu_pdf_drive_id, reverification_required, reverification_reason, reverification_requested_by, reverification_requested_at, reverification_completed_at, last_edited_by, last_edited_at, creator:created_by(id, full_name, role)')
          .eq('created_by', adminId)
          .eq('is_archived', false);

        if (filter === 'draft') {
          query = query.eq('status', 'draft');
        } else if (filter === 'submitted') {
          query = query.eq('status', 'submitted');
        } else if (filter === 'published') {
          query = query.eq('status', 'published');
        } else if (filter === 'changes_requested') {
          query = query.eq('status', 'draft').not('review_notes', 'is', null);
        } else if (filter === 'reverification_required') {
          query = query.eq('reverification_required', true);
        }

        query = query.order('updated_at', { ascending: false });

        const { data, error } = await query;
        if (error) throw error;
        return ((data || []).map((row: any) => ({
          ...row,
          created_by_name: row.creator?.full_name || 'Unknown Admin',
        }))) as Business[];
      } catch (err) {
        console.error('Error fetching normal admin businesses:', err);
        return [];
      }
    }, 10000);
  },

  // --- CONTINUE YOUR WORK (DRAFTS) ---
  async getNormalAdminDrafts(adminId: string, limit: number = 3): Promise<Business[]> {
    const key = `normal_admin_drafts_${adminId}_${limit}`;
    return queryCache.fetch(key, async () => {
      try {
        const { data, error } = await supabase
          .from('businesses')
          .select('id, name, category, price_level, locality, address, shop_timings, opening_hours, cover_photo_url, status, is_archived, created_at, created_by, updated_at, review_notes, google_maps_url, menu_pdf_drive_link, menu_pdf_drive_id')
          .eq('created_by', adminId)
          .eq('status', 'draft')
          .eq('is_archived', false)
          .order('updated_at', { ascending: false })
          .limit(limit);

        if (error) throw error;
        return (data as Business[]) || [];
      } catch (err) {
        console.error('Error fetching drafts:', err);
        return [];
      }
    }, 15000);
  },

  // --- RECENT SUBMISSIONS ---
  async getNormalAdminRecentSubmissions(adminId: string, limit: number = 3): Promise<Business[]> {
    const key = `normal_admin_recent_sub_${adminId}_${limit}`;
    return queryCache.fetch(key, async () => {
      try {
        const { data, error } = await supabase
          .from('businesses')
          .select('id, name, category, locality, shop_timings, opening_hours, cover_photo_url, status, is_archived, submitted_at, updated_at, review_notes')
          .eq('created_by', adminId)
          .eq('is_archived', false)
          .order('updated_at', { ascending: false })
          .limit(limit);

        if (error) throw error;
        return (data as Business[]) || [];
      } catch (err) {
        console.error('Error fetching recent submissions:', err);
        return [];
      }
    }, 15000);
  },

  // --- DELETE DRAFT ---
  async deleteDraft(businessId: string): Promise<void> {
    const { error } = await supabase
      .from('businesses')
      .delete()
      .eq('id', businessId)
      .eq('status', 'draft');

    if (error) throw error;
    invalidateAllDataCaches();
  },

  // --- SUBMIT BUSINESS FOR REVIEW (SECURE) ---
  async submitNormalAdminBusiness(businessId: string): Promise<Business> {
    try {
      const { data: rpcData, error: rpcErr } = await supabase.rpc('submit_business', {
        p_business_id: businessId,
      });

      if (!rpcErr) {
        if (rpcData && rpcData.success === false) {
          throw new Error(rpcData.error || 'Failed to submit business for review');
        }
        invalidateAllDataCaches();
        broadcastSyncEvent('BUSINESS_SUBMITTED', { businessId });
        const updated = await this.getBusinessById(businessId);
        return updated!;
      }

      if (rpcErr && !rpcErr.message?.includes('could not find function') && !rpcErr.message?.includes('does not exist')) {
        throw new Error(rpcErr.message);
      }
    } catch (e: any) {
      if (e.message && !e.message.includes('could not find function') && !e.message.includes('does not exist')) {
        throw e;
      }
    }

    // Fallback direct update
    const currentUser = getSessionUser();
    const { data, error } = await supabase
      .from('businesses')
      .update({
        status: 'submitted',
        submitted_at: new Date().toISOString(),
        review_notes: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', businessId)
      .select()
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      throw new Error('Business listing not found or permission denied to submit.');
    }

    // Log activity
    await supabase.from('activity_logs').insert({
      business_id: businessId,
      performed_by: currentUser?.id && currentUser.id.length > 20 ? currentUser.id : undefined,
      action_type: 'BUSINESS_SUBMITTED',
      description: `Submitted ${data.name} for review`,
      metadata: { business_name: data.name, locality: data.locality },
    });

    invalidateAllDataCaches();
    broadcastSyncEvent('BUSINESS_SUBMITTED', { businessId });
    return data as Business;
  },

  // --- IN-APP NOTIFICATIONS ---
  async getNotifications(adminId: string): Promise<Notification[]> {
    const key = `notifications_${adminId}`;
    return queryCache.fetch(key, async () => {
      try {
        const { data, error } = await supabase
          .from('notifications')
          .select('*')
          .eq('recipient_admin_id', adminId)
          .order('created_at', { ascending: false })
          .limit(20);

        if (error) throw error;
        return (data as Notification[]) || [];
      } catch (err) {
        return [];
      }
    }, 10000);
  },

  async getUnreadNotificationCount(adminId: string): Promise<number> {
    const key = `notifications_unread_${adminId}`;
    return queryCache.fetch(key, async () => {
      try {
        const { count, error } = await supabase
          .from('notifications')
          .select('*', { count: 'exact', head: true })
          .eq('recipient_admin_id', adminId)
          .is('read_at', null);

        if (error) throw error;
        return count ?? 0;
      } catch (err) {
        return 0;
      }
    }, 10000);
  },

  async markNotificationAsRead(id: string): Promise<void> {
    await supabase
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('id', id);

    queryCache.invalidate('notifications_');
  },

  async markAllNotificationsAsRead(adminId: string): Promise<void> {
    await supabase
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('recipient_admin_id', adminId)
      .is('read_at', null);

    queryCache.invalidate('notifications_');
  },

  // --- SUPER ADMIN: INVITE & MANAGE ADMINS ---
  async inviteNormalAdmin(data: { full_name: string; email: string }): Promise<Admin> {
    const normalizedEmail = data.email.trim().toLowerCase();
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173';

    // 1. Verify active session and refresh token if expiring
    let { data: { session } } = await supabase.auth.getSession();
    if (session && session.expires_at) {
      const isExpiring = (session.expires_at * 1000 - Date.now()) < 60000;
      if (isExpiring) {
        const { data: refreshData, error: refreshErr } = await supabase.auth.refreshSession();
        if (!refreshErr && refreshData?.session) {
          session = refreshData.session;
        }
      }
    }

    if (!session?.access_token) {
      throw new Error('Authentication required: No active Super Admin session found. Please sign in with your email and password to send invitations.');
    }

    // 2. Invoke Edge Function: invite-admin with verified bearer token
    const { data: edgeData, error: edgeError } = await supabase.functions.invoke('invite-admin', {
      headers: {
        Authorization: `Bearer ${session.access_token}`,
      },
      body: {
        email: normalizedEmail,
        full_name: data.full_name.trim(),
        action: 'invite',
        redirectTo: `${origin}/auth/accept-invite`,
      },
    });

    if (edgeError) {
      let message = edgeError.message;
      let diagnosis = '';
      try {
        if ('context' in edgeError && typeof (edgeError as any).context?.json === 'function') {
          const body = await (edgeError as any).context.json();
          if (body?.error) message = body.error;
          if (body?.code) message += ` [Error Code: ${body.code}${body.status ? ` | Status: ${body.status}` : ''}]`;
          if (body?.smtp_diagnosis?.checklist) {
            diagnosis = `\n\nSMTP Diagnostic Checklist:\n${body.smtp_diagnosis.checklist.join('\n')}`;
          }
        }
      } catch (_) {}

      throw new Error((message || 'Failed to send admin invitation.') + diagnosis);
    }

    if (edgeData?.error) {
      throw new Error(edgeData.error);
    }

    if (!edgeData?.admin) {
      throw new Error('Supabase Auth invitation could not be created or delivered.');
    }

    invalidateAllDataCaches();
    return edgeData.admin as Admin;
  },

  async resendInvitation(email: string): Promise<void> {
    const normalizedEmail = email.trim().toLowerCase();
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173';

    // 1. Verify active session
    let { data: { session } } = await supabase.auth.getSession();
    if (session && session.expires_at && (session.expires_at * 1000 - Date.now() < 60000)) {
      const { data: refreshData } = await supabase.auth.refreshSession();
      if (refreshData?.session) session = refreshData.session;
    }

    if (!session?.access_token) {
      throw new Error('Authentication required: Please sign in as Super Admin to resend invitations.');
    }

    const { data: edgeData, error: edgeError } = await supabase.functions.invoke('invite-admin', {
      headers: {
        Authorization: `Bearer ${session.access_token}`,
      },
      body: {
        email: normalizedEmail,
        action: 'resend',
        resend: true,
        redirectTo: `${origin}/auth/accept-invite`,
      },
    });

    if (edgeError) {
      let message = edgeError.message;
      try {
        if ('context' in edgeError && typeof (edgeError as any).context?.json === 'function') {
          const body = await (edgeError as any).context.json();
          if (body?.error) message = body.error;
        }
      } catch (_) {}
      throw new Error(message || 'Failed to resend invitation email.');
    }

    if (edgeData?.error) {
      throw new Error(edgeData.error);
    }

    invalidateAllDataCaches();
  },

  async revokeInvitation(adminId: string): Promise<void> {
    let { data: { session } } = await supabase.auth.getSession();
    if (session && session.expires_at && (session.expires_at * 1000 - Date.now() < 60000)) {
      const { data: refreshData } = await supabase.auth.refreshSession();
      if (refreshData?.session) session = refreshData.session;
    }

    if (!session?.access_token) {
      throw new Error('Authentication required: Please sign in as Super Admin to revoke invitations.');
    }

    const { data: edgeData, error: edgeError } = await supabase.functions.invoke('invite-admin', {
      headers: {
        Authorization: `Bearer ${session.access_token}`,
      },
      body: {
        admin_id: adminId,
        action: 'revoke',
      },
    });

    if (edgeError) {
      let message = edgeError.message;
      try {
        if ('context' in edgeError && typeof (edgeError as any).context?.json === 'function') {
          const body = await (edgeError as any).context.json();
          if (body?.error) message = body.error;
        }
      } catch (_) {}
      throw new Error(message || 'Failed to revoke invitation.');
    } else if (edgeData?.error) {
      throw new Error(edgeData.error);
    }

    invalidateAllDataCaches();
  },

  async deactivateAdmin(adminId: string): Promise<Admin> {
    const { data, error } = await supabase
      .from('admins')
      .update({
        status: 'deactivated',
        deactivated_at: new Date().toISOString(),
      })
      .eq('id', adminId)
      .select()
      .single();

    if (error) throw error;
    invalidateAllDataCaches();
    return data as Admin;
  },

  async reactivateAdmin(adminId: string): Promise<Admin> {
    const { data, error } = await supabase
      .from('admins')
      .update({
        status: 'active',
        deactivated_at: null,
      })
      .eq('id', adminId)
      .select()
      .single();

    if (error) throw error;
    invalidateAllDataCaches();
    return data as Admin;
  },
};
