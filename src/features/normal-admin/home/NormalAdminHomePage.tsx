import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { 
  Plus, 
  CheckCircle, 
  Clock, 
  FileText, 
  ChevronRight, 
  Trophy, 
  TrendingUp, 
  BookOpen, 
  HelpCircle, 
  MapPin, 
  ArrowRight,
  AlertTriangle,
  X
} from 'lucide-react';
import { useAuth } from '@/features/auth/AuthContext';
import { zipbiApi } from '@/lib/supabase/client';
import { useSyncListener } from '@/lib/hooks/useSyncListener';
import { queryCache } from '@/lib/cache/queryCache';
import { Business, NormalAdminMetrics, TopContributor } from '@/types';
import { Card } from '@/components/shared/Card';
import { Button } from '@/components/shared/Button';
import { Badge } from '@/components/shared/Badge';

export const NormalAdminHomePage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  // Optimistic initial state from queryCache
  const [metrics, setMetrics] = useState<NormalAdminMetrics>(() => 
    queryCache.getImmediate<NormalAdminMetrics>(`normal_admin_stats_${user?.id}`) || {
      published: 0,
      under_review: 0,
      drafts: 0,
      monthly_position: 4,
      total_published_all_time: 0,
    }
  );
  const [drafts, setDrafts] = useState<Business[]>(() => 
    queryCache.getImmediate<Business[]>(`normal_admin_drafts_${user?.id}_3`) || []
  );
  const [recentSubmissions, setRecentSubmissions] = useState<Business[]>(() => 
    queryCache.getImmediate<Business[]>(`normal_admin_recent_sub_${user?.id}_3`) || []
  );
  const [reverificationItems, setReverificationItems] = useState<Business[]>([]);

  const [isLeaderboardOpen, setIsLeaderboardOpen] = useState(false);
  const [leaderboardPeriod, setLeaderboardPeriod] = useState<'week' | 'month' | 'all'>('month');
  const [leaderboard, setLeaderboard] = useState<TopContributor[]>([]);
  const [isLeaderboardLoading, setIsLeaderboardLoading] = useState(false);
  const [isGuidelinesOpen, setIsGuidelinesOpen] = useState(false);

  const loadData = useCallback(async () => {
    if (!user) return;
    try {
      const [m, d, rec, allBiz] = await Promise.all([
        zipbiApi.getNormalAdminStats(user.id),
        zipbiApi.getNormalAdminDrafts(user.id, 3),
        zipbiApi.getNormalAdminRecentSubmissions(user.id, 3),
        zipbiApi.getNormalAdminBusinesses(user.id),
      ]);
      setMetrics(m);
      setDrafts(d);
      setRecentSubmissions(rec);
      setReverificationItems(allBiz.filter(b => Boolean(b.reverification_required)));
    } catch (e) {
      console.error(e);
    }
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Live real-time & cross-tab synchronization listener
  useSyncListener(loadData);

  const loadLeaderboard = async () => {
    try {
      setIsLeaderboardLoading(true);
      const data = await zipbiApi.getTopContributors(leaderboardPeriod);
      setLeaderboard(data);
    } catch (e) {
      console.error(e);
    } finally {
      setIsLeaderboardLoading(false);
    }
  };

  useEffect(() => {
    if (isLeaderboardOpen) {
      loadLeaderboard();
    }
  }, [isLeaderboardOpen, leaderboardPeriod]);

  const getStatusBadge = (biz: Business) => {
    if (biz.reverification_required) {
      return <Badge variant="reverification_required" />;
    }
    if (biz.status === 'draft' && biz.review_notes) {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-100 text-orange-800 border border-orange-200">
          Changes Requested
        </span>
      );
    }
    switch (biz.status) {
      case 'published':
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
            Published
          </span>
        );
      case 'submitted':
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
            Under Review
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
            Draft
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* ========================================================================= */}
      {/* 1. WELCOME HEADER                                                        */}
      {/* ========================================================================= */}
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
          Welcome back, {user?.full_name?.split(' ')[0] || 'Admin'}
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Manage listings, track reviews, and contribute verified businesses in Coimbatore.
        </p>
      </div>

      {/* Reverification Alert Banner */}
      {reverificationItems.length > 0 && (
        <div className="bg-amber-50 border border-amber-200/90 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs animate-in fade-in">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-100 flex items-center justify-center text-amber-700 shrink-0 mt-0.5">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-amber-950 flex items-center gap-2">
                <span>Reverification Required ({reverificationItems.length})</span>
                <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
              </h3>
              <p className="text-xs text-amber-800 mt-0.5 leading-relaxed">
                Super Admin requested reverification for <strong>{reverificationItems[0].name}</strong>. Please review the notes and confirm or edit the listing.
              </p>
            </div>
          </div>
          <Button
            onClick={() => navigate(`/admin/listings/${reverificationItems[0].id}`)}
            variant="secondary"
            size="sm"
            className="bg-white border-amber-300 text-amber-900 hover:bg-amber-100 shrink-0 font-bold self-start sm:self-auto"
          >
            Review & Confirm
          </Button>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 2. MAIN CTA BUTTON (PROMINENT FULL-WIDTH TOUCH TARGET ON MOBILE)          */}
      {/* ========================================================================= */}
      <div className="md:hidden">
        <Button
          onClick={() => navigate('/admin/businesses/new')}
          variant="primary"
          size="lg"
          icon={<Plus className="w-5 h-5" />}
          className="w-full justify-center bg-[#0D9488] hover:bg-[#0f766e] text-white py-3.5 text-sm font-bold shadow-md shadow-teal-900/10 rounded-2xl"
        >
          Add New Business
        </Button>
      </div>

      {/* ========================================================================= */}
      {/* 3. DESKTOP HERO PROMO CARD (Matches Desktop Screenshot)                   */}
      {/* ========================================================================= */}
      <div className="hidden md:grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Hero Box (8 cols) */}
        <div className="lg:col-span-8 bg-gradient-to-br from-slate-50 via-teal-50/20 to-teal-50/40 rounded-2xl border border-slate-200/80 p-6 flex flex-col justify-between shadow-xs">
          <div className="space-y-2 max-w-lg">
            <h2 className="text-base font-bold text-slate-900 tracking-tight">
              Add a New Business
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Add local cafes, bakeries, or restaurants to ZipBi. Submit detailed profiles for review to help them get discovered in Coimbatore.
            </p>
          </div>
          <div className="pt-4">
            <Button
              onClick={() => navigate('/admin/businesses/new')}
              variant="primary"
              size="md"
              icon={<Plus className="w-4 h-4" />}
              className="bg-[#0D9488] hover:bg-[#0f766e] text-white font-semibold rounded-xl"
            >
              Add New Business
            </Button>
          </div>
        </div>

        {/* Right Rail: Contribution Position & Quick Actions (4 cols) */}
        <div className="lg:col-span-4 space-y-4">
          {/* Contribution Card */}
          <Card className="p-4 bg-white border border-slate-200/80 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <Trophy className="w-4 h-4 text-teal-600" />
                <h3 className="text-xs font-bold text-slate-900">Your Contribution</h3>
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                {metrics.published > 0
                  ? `You have contributed ${metrics.published} published ${metrics.published === 1 ? 'business' : 'businesses'} on ZipBi.`
                  : 'No published contributions yet on ZipBi.'}
              </p>
            </div>

            {metrics.monthly_position ? (
              <div className="mt-3 p-2.5 rounded-xl bg-teal-50/70 border border-teal-100 flex items-center justify-between">
                <div>
                  <span className="text-[10px] text-teal-700 font-semibold block uppercase tracking-wider">Monthly Position</span>
                  <span className="text-lg font-bold text-teal-900">#{metrics.monthly_position}</span>
                </div>
                <TrendingUp className="w-4 h-4 text-teal-600" />
              </div>
            ) : (
              <div className="mt-3 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-xs font-bold text-slate-800 block">Not Ranked Yet</span>
                <span className="text-[11px] text-slate-500 block mt-0.5">
                  Your ranking will appear once your first business is published.
                </span>
              </div>
            )}

            <button
              onClick={() => setIsLeaderboardOpen(true)}
              className="mt-3 text-xs font-semibold text-teal-600 hover:text-teal-700 flex items-center gap-1 group"
            >
              <span>View Leaderboard</span>
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
            </button>
          </Card>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 4. MY CONTRIBUTIONS STATS ROW (3 Clean Metric Cards)                      */}
      {/* ========================================================================= */}
      <div>
        <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-3">
          My Contributions
        </h2>
        <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
          {/* Card 1: Published */}
          <div className="bg-white rounded-xl border border-slate-200/80 p-3.5 sm:p-4 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-xs font-medium text-slate-600">Published</span>
              <CheckCircle className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-xl sm:text-2xl font-bold text-slate-900">
              {metrics.published}
            </div>
            <span className="text-[10px] text-slate-400 mt-0.5 block">Live in directory</span>
          </div>

          {/* Card 2: Under Review */}
          <div className="bg-white rounded-xl border border-slate-200/80 p-3.5 sm:p-4 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-xs font-medium text-slate-600">Under Review</span>
              <Clock className="w-4 h-4 text-amber-600" />
            </div>
            <div className="text-xl sm:text-2xl font-bold text-slate-900">
              {metrics.under_review}
            </div>
            <span className="text-[10px] text-slate-400 mt-0.5 block">Awaiting approval</span>
          </div>

          {/* Card 3: Drafts */}
          <div className="bg-white rounded-xl border border-slate-200/80 p-3.5 sm:p-4 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-xs font-medium text-slate-600">Drafts</span>
              <FileText className="w-4 h-4 text-slate-400" />
            </div>
            <div className="text-xl sm:text-2xl font-bold text-slate-900">
              {metrics.drafts}
            </div>
            <span className="text-[10px] text-slate-400 mt-0.5 block">In progress</span>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 5. CONTINUE YOUR WORK (DRAFTS) & RECENT SUBMISSIONS                       */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Continue Your Work (Drafts) */}
        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                Continue Your Work
              </h3>
              <p className="text-[11px] text-slate-400">
                Pick up where you left off.
              </p>
            </div>
            <Link
              to="/admin/listings"
              className="text-xs font-semibold text-teal-600 hover:text-teal-700 flex items-center gap-0.5"
            >
              <span>View All</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="space-y-2.5">
            {drafts.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                No active drafts. Tap "+ Add New Business" to start!
              </div>
            ) : (
              drafts.map((b) => (
                <div
                  key={b.id}
                  onClick={() => navigate(`/admin/businesses/new?edit=${b.id}`)}
                  className="flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-50 border border-slate-100 hover:border-slate-200 cursor-pointer transition-all group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={b.cover_photo_url || 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=150'}
                      alt={b.name}
                      className="w-10 h-10 rounded-xl object-cover shrink-0 border border-slate-200"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 group-hover:text-teal-600 transition-colors truncate">
                        {b.name || 'Untitled Draft'}
                      </p>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-0.5">
                        <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                        <span className="truncate">{b.locality || 'Coimbatore'}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                      Draft
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-slate-600 transition-colors" />
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>

        {/* Recent Submissions */}
        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                Recent Submissions
              </h3>
              <p className="text-[11px] text-slate-400">
                Your latest business submissions.
              </p>
            </div>
            <Link
              to="/admin/listings"
              className="text-xs font-semibold text-teal-600 hover:text-teal-700 flex items-center gap-0.5"
            >
              <span>View All</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="space-y-2.5">
            {recentSubmissions.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                No submissions yet. Add your first café!
              </div>
            ) : (
              recentSubmissions.map((b) => (
                <div
                  key={b.id}
                  onClick={() => navigate(`/admin/listings/${b.id}`)}
                  className="flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-50 border border-slate-100 hover:border-slate-200 cursor-pointer transition-all group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={b.cover_photo_url || 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=150'}
                      alt={b.name}
                      className="w-10 h-10 rounded-xl object-cover shrink-0 border border-slate-200"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 group-hover:text-teal-600 transition-colors truncate">
                        {b.name}
                      </p>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-0.5">
                        <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                        <span className="truncate">{b.locality}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {getStatusBadge(b)}
                    <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-slate-600 transition-colors" />
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      {/* ========================================================================= */}
      {/* 6. QUICK ACTIONS & GUIDELINES (Mobile & Desktop)                         */}
      {/* ========================================================================= */}
      <Card className="p-4 sm:p-5">
        <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-3">
          Quick Actions & Resources
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div
            onClick={() => setIsGuidelinesOpen(true)}
            className="flex items-center justify-between p-3 rounded-xl border border-slate-200/80 hover:bg-slate-50 cursor-pointer transition-colors"
          >
            <div className="flex items-center gap-3">
              <BookOpen className="w-4 h-4 text-teal-600" />
              <div>
                <p className="text-xs font-bold text-slate-900">How to Add a Business</p>
                <p className="text-[11px] text-slate-400">Step-by-step submission guide</p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-300" />
          </div>

          <div
            onClick={() => setIsGuidelinesOpen(true)}
            className="flex items-center justify-between p-3 rounded-xl border border-slate-200/80 hover:bg-slate-50 cursor-pointer transition-colors"
          >
            <div className="flex items-center gap-3">
              <HelpCircle className="w-4 h-4 text-teal-600" />
              <div>
                <p className="text-xs font-bold text-slate-900">Submission Guidelines</p>
                <p className="text-[11px] text-slate-400">Photo & menu quality checklist</p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-300" />
          </div>
        </div>
      </Card>

      {/* ========================================================================= */}
      {/* 7. LEADERBOARD MODAL                                                     */}
      {/* ========================================================================= */}
      {isLeaderboardOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Trophy className="w-5 h-5 text-amber-500" />
                <h3 className="font-bold text-sm text-slate-900">Admin Leaderboard</h3>
              </div>
              <button
                onClick={() => setIsLeaderboardOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Time Filter Pills */}
            <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl">
              {(['week', 'month', 'all'] as const).map((p) => (
                <button
                  key={p}
                  onClick={() => setLeaderboardPeriod(p)}
                  className={`flex-1 py-1 text-xs font-bold rounded-lg transition-all ${
                    leaderboardPeriod === p ? 'bg-white text-teal-700 shadow-xs' : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  {p === 'week' ? 'This Week' : p === 'month' ? 'This Month' : 'All Time'}
                </button>
              ))}
            </div>

            {/* List */}
            <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
              {isLeaderboardLoading ? (
                <div className="py-8 text-center text-xs text-slate-400">Loading rankings...</div>
              ) : leaderboard.length === 0 ? (
                <div className="py-10 px-4 text-center space-y-1">
                  <div className="text-xs font-bold text-slate-800">No Contributions Yet</div>
                  <p className="text-[11px] text-slate-500 max-w-xs mx-auto">
                    Leaderboard rankings will appear once admins start getting businesses published on ZipBi.
                  </p>
                </div>
              ) : (
                leaderboard.map((c) => (
                  <div key={c.admin_id} className="py-3 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-3">
                      <span className="w-6 h-6 rounded-full bg-slate-100 font-bold text-slate-700 flex items-center justify-center text-[11px]">
                        {c.rank}
                      </span>
                      <span className="font-semibold text-slate-900">{c.admin_name}</span>
                    </div>
                    <span className="font-bold text-teal-700">{c.approved_count} approved</span>
                  </div>
                ))
              )}
            </div>

            <Button
              onClick={() => setIsLeaderboardOpen(false)}
              variant="secondary"
              size="md"
              className="w-full justify-center"
            >
              Close
            </Button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 8. GUIDELINES MODAL                                                      */}
      {/* ========================================================================= */}
      {isGuidelinesOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-sm text-slate-900">Café Scout Guidelines</h3>
              <button
                onClick={() => setIsGuidelinesOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs text-slate-600 space-y-3 leading-relaxed max-h-80 overflow-y-auto">
              <div>
                <h4 className="font-bold text-slate-900">1. Accurate Coordinates</h4>
                <p>When you are at the café, open Google Maps, tap Share, and copy the link. Our system automatically extracts the exact coordinates.</p>
              </div>
              <div>
                <h4 className="font-bold text-slate-900">2. High-Quality Cover Photos</h4>
                <p>Upload a clear photo of the café storefront or seating to Google Drive, set sharing to "Anyone with the link can view", and paste the link in Step 3.</p>
              </div>
              <div>
                <h4 className="font-bold text-slate-900">3. Easy Menu Import</h4>
                <p>You can either type menu items one by one or paste text using the format <code>CATEGORY: Beverages \n Cold Coffee - 150 (veg)</code>.</p>
              </div>
              <div>
                <h4 className="font-bold text-slate-900">4. Super Admin Review</h4>
                <p>Once submitted, our Super Admin team checks the listing. If adjustments are needed, you will receive friendly feedback to make quick edits and resubmit.</p>
              </div>
            </div>

            <Button
              onClick={() => setIsGuidelinesOpen(false)}
              variant="primary"
              size="md"
              className="w-full justify-center bg-[#0D9488] text-white"
            >
              Got it, thanks!
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
