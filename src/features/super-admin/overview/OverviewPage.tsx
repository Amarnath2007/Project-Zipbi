import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { 
  Store, 
  CheckCircle, 
  Clock, 
  Users, 
  FileText, 
  Trophy, 
  Activity, 
  MapPin, 
  User as UserIcon, 
  ArrowRight,
  Check,
  Edit3,
  RotateCcw,
  Trash2
} from 'lucide-react';
import { zipbiApi } from '@/lib/supabase/client';
import { useSyncListener } from '@/lib/hooks/useSyncListener';
import { queryCache } from '@/lib/cache/queryCache';
import { Business, DashboardMetrics, TopContributor, ActivityLog } from '@/types';
import { KpiCard } from './KpiCard';
import { Card } from '@/components/shared/Card';
import { StatusDonutChart } from '@/components/charts/StatusDonutChart';
import { KpiCardSkeleton, Skeleton } from '@/components/shared/LoadingSkeleton';
import { formatRelativeTime } from '@/lib/utils/formatters';

export const OverviewPage: React.FC = () => {
  const navigate = useNavigate();

  // Instant optimistic data from in-memory cache if available
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(() => 
    queryCache.getImmediate<DashboardMetrics>('dashboard_metrics') || null
  );
  const [pendingSubmissions, setPendingSubmissions] = useState<Business[]>(() => 
    queryCache.getImmediate<Business[]>('pending_reviews_5') || []
  );
  const [topContributors, setTopContributors] = useState<TopContributor[]>(() => 
    queryCache.getImmediate<TopContributor[]>('top_contributors_month') || []
  );
  const [contributorsPeriod, setContributorsPeriod] = useState<'week' | 'month' | 'all'>('month');
  const [recentActivities, setRecentActivities] = useState<ActivityLog[]>(() => 
    queryCache.getImmediate<ActivityLog[]>('recent_activities_4_{}') || []
  );

  // Independent non-blocking loading states per section
  const [isMetricsLoading, setIsMetricsLoading] = useState(!metrics);
  const [isSubmissionsLoading, setIsSubmissionsLoading] = useState(pendingSubmissions.length === 0);
  const [isContributorsLoading, setIsContributorsLoading] = useState(topContributors.length === 0);
  const [isActivitiesLoading, setIsActivitiesLoading] = useState(recentActivities.length === 0);

  const loadAllDashboardData = useCallback(() => {
    // 1. Prioritize KPI Metrics (sub-millisecond when cached or sub-15ms via RPC)
    zipbiApi.getDashboardMetrics()
      .then((m) => {
        setMetrics(m);
        setIsMetricsLoading(false);
      })
      .catch((err) => {
        console.error('Error fetching dashboard metrics:', err);
        setIsMetricsLoading(false);
      });

    // 2. Fetch Review Queue Submissions independently
    zipbiApi.getPendingReviews(5)
      .then((pending) => {
        setPendingSubmissions(pending);
        setIsSubmissionsLoading(false);
      })
      .catch((err) => {
        console.error('Error fetching pending reviews:', err);
        setIsSubmissionsLoading(false);
      });

    // 3. Fetch Top Contributors independently
    zipbiApi.getTopContributors(contributorsPeriod)
      .then((contributors) => {
        setTopContributors(contributors.slice(0, 3));
        setIsContributorsLoading(false);
      })
      .catch((err) => {
        console.error('Error fetching top contributors:', err);
        setIsContributorsLoading(false);
      });

    // 4. Fetch Recent Activities independently
    zipbiApi.getRecentActivities(4)
      .then((acts) => {
        setRecentActivities(acts);
        setIsActivitiesLoading(false);
      })
      .catch((err) => {
        console.error('Error fetching recent activities:', err);
        setIsActivitiesLoading(false);
      });
  }, [contributorsPeriod]);

  useEffect(() => {
    loadAllDashboardData();
  }, [loadAllDashboardData]);

  // Live real-time & cross-tab synchronization listener
  useSyncListener(loadAllDashboardData);

  const getActivityIcon = (type: string) => {
    switch (type) {
      case 'BUSINESS_APPROVED':
        return (
          <div className="w-7 h-7 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 border border-emerald-200">
            <Check className="w-3.5 h-3.5" />
          </div>
        );
      case 'BUSINESS_SUBMITTED':
        return (
          <div className="w-7 h-7 rounded-full bg-purple-50 text-purple-600 flex items-center justify-center shrink-0 border border-purple-200">
            <FileText className="w-3.5 h-3.5" />
          </div>
        );
      case 'BUSINESS_CREATED':
        return (
          <div className="w-7 h-7 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0 border border-amber-200">
            <Edit3 className="w-3.5 h-3.5" />
          </div>
        );
      case 'CHANGES_REQUESTED':
        return (
          <div className="w-7 h-7 rounded-full bg-sky-50 text-sky-600 flex items-center justify-center shrink-0 border border-sky-200">
            <RotateCcw className="w-3.5 h-3.5" />
          </div>
        );
      case 'BUSINESS_DELETED':
        return (
          <div className="w-7 h-7 rounded-full bg-red-50 text-red-600 flex items-center justify-center shrink-0 border border-red-200">
            <Trash2 className="w-3.5 h-3.5" />
          </div>
        );
      default:
        return (
          <div className="w-7 h-7 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
            <Activity className="w-3.5 h-3.5" />
          </div>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* 4 KPI Cards - exact visual from screenshot */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {isMetricsLoading && !metrics ? (
          Array.from({ length: 4 }).map((_, i) => <KpiCardSkeleton key={i} />)
        ) : metrics ? (
          <>
            {/* Card 1: Total Businesses */}
            <KpiCard
              title="Total Businesses"
              value={metrics.total_businesses}
              trend={metrics.total_businesses_trend}
              trendDirection="up"
              subtitle="All listings on ZipBi"
              icon={<Store className="w-5 h-5" />}
              iconBgColor="bg-teal-50"
              iconColor="text-teal-600"
            />

            {/* Card 2: Published Businesses */}
            <KpiCard
              title="Published Businesses"
              value={metrics.published_businesses}
              trend={metrics.published_businesses_trend}
              trendDirection="up"
              subtitle="Live in public directory"
              icon={<CheckCircle className="w-5 h-5" />}
              iconBgColor="bg-emerald-50"
              iconColor="text-emerald-600"
            />

            {/* Card 3: Pending Reviews */}
            <KpiCard
              title="Pending Reviews"
              value={metrics.pending_reviews}
              subtitle="Submissions awaiting approval"
              icon={<Clock className="w-5 h-5" />}
              iconBgColor="bg-amber-50"
              iconColor="text-amber-600"
            />

            {/* Card 4: Active Admins (Normal Admins) */}
            <KpiCard
              title="Active Admins"
              value={metrics.active_admins}
              trend={metrics.active_admins_trend}
              trendDirection="up"
              subtitle="Active Normal Admins"
              icon={<Users className="w-5 h-5" />}
              iconBgColor="bg-indigo-50"
              iconColor="text-indigo-600"
            />
          </>
        ) : (
          <div className="col-span-full py-4 text-center text-xs text-slate-400">
            Metrics temporarily unavailable
          </div>
        )}
      </div>

      {/* Row 2: Submissions Awaiting Review & Top Contributors */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Submissions Awaiting Review (8 cols on xl, 7 on lg) */}
        <Card className="lg:col-span-7 xl:col-span-8 flex flex-col justify-between p-5 sm:p-6 h-full">
          <div>
            {/* Header */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Submissions Awaiting Review
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Review and approve business listings from your admin team.
                  </p>
                </div>
              </div>
              <Link
                to="/super-admin/reviews"
                className="text-xs font-semibold text-teal-600 hover:text-teal-700 flex items-center gap-1 group"
              >
                <span>View All</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </div>

            {/* Submissions Table with granular non-blocking loader */}
            {isSubmissionsLoading && pendingSubmissions.length === 0 ? (
              <div className="py-6 space-y-3">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="flex items-center gap-3 py-2 border-b border-slate-50">
                    <Skeleton className="w-10 h-10 rounded-xl shrink-0" />
                    <div className="flex-1 space-y-1.5">
                      <Skeleton className="w-1/3 h-3.5" />
                      <Skeleton className="w-1/5 h-2.5" />
                    </div>
                    <Skeleton className="w-20 h-3" />
                    <Skeleton className="w-16 h-7 rounded-lg" />
                  </div>
                ))}
              </div>
            ) : (
              <div className="overflow-x-auto mt-2">
                <table className="w-full text-left text-xs table-fixed">
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                      <th className="py-3 px-3 w-[38%] min-w-[200px]">Business</th>
                      <th className="py-3 px-3 w-[22%] min-w-[120px]">Location</th>
                      <th className="py-3 px-3 w-[16%] min-w-[100px]">Submitted By</th>
                      <th className="py-3 px-3 w-[12%] min-w-[80px]">Date</th>
                      <th className="py-3 px-3 w-[12%] min-w-[80px] text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50 text-xs">
                    {pendingSubmissions.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-400">
                          No submissions currently awaiting review.
                        </td>
                      </tr>
                    ) : (
                      pendingSubmissions.map((biz) => (
                        <tr key={biz.id} className="hover:bg-slate-50/70 transition-colors h-[64px]">
                          {/* Business name + thumbnail + category */}
                          <td className="py-2.5 px-3 align-middle">
                            <div className="flex items-center gap-3">
                              <img
                                src={biz.cover_photo_url}
                                alt={biz.name}
                                className="w-12 h-12 rounded-xl object-cover shrink-0 border border-slate-200/80 shadow-xs"
                                onError={(e) => {
                                  (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=200';
                                }}
                              />
                              <div className="min-w-0 flex-1">
                                <div className="font-semibold text-slate-900 hover:text-teal-600 cursor-pointer truncate" onClick={() => navigate(`/super-admin/reviews/${biz.id}`)}>
                                  {biz.name}
                                </div>
                                <div className="text-[11px] text-slate-400 truncate mt-0.5">{biz.category}</div>
                              </div>
                            </div>
                          </td>

                          {/* Location */}
                          <td className="py-2.5 px-3 align-middle text-slate-600">
                            <div className="flex items-center gap-1.5">
                              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="truncate">{biz.locality}</span>
                            </div>
                          </td>

                          {/* Submitted By */}
                          <td className="py-2.5 px-3 align-middle text-slate-600">
                            <div className="flex items-center gap-1.5">
                              <UserIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="truncate">{biz.created_by_name || 'Unknown Admin'}</span>
                            </div>
                          </td>

                          {/* Submitted On */}
                          <td className="py-2.5 px-3 align-middle text-slate-500 whitespace-nowrap">
                            {biz.submitted_at ? formatRelativeTime(biz.submitted_at) : 'Recently'}
                          </td>

                          {/* Review Action */}
                          <td className="py-2.5 px-3 align-middle text-right whitespace-nowrap">
                            <button
                              onClick={() => navigate(`/super-admin/reviews/${biz.id}`)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-600 hover:text-teal-700 bg-teal-50 hover:bg-teal-100/80 px-2.5 py-1 rounded-lg transition-colors border border-teal-200/60"
                            >
                              <span>Review</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </Card>

        {/* Top Contributors Card */}
        <Card className="lg:col-span-5 xl:col-span-4 flex flex-col justify-between p-6 h-full">
          {/* Header & Controls Area */}
          <div>
            {/* Row 1: Trophy icon and "Top Contributors" heading */}
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <Trophy className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-bold text-slate-900">
                Top Contributors
              </h3>
            </div>

            {/* Row 2: Subtitle */}
            <p className="text-xs text-slate-400 mt-1 pl-[42px]">
              Admins with the most approved listings.
            </p>

            {/* Row 3: Timeframe Selector (This Week / This Month / All Time) */}
            <div className="mt-3.5 flex items-center p-1 bg-slate-50 border border-slate-200/60 rounded-xl">
              {(['week', 'month', 'all'] as const).map((period) => {
                const labels: Record<string, string> = {
                  week: 'This Week',
                  month: 'This Month',
                  all: 'All Time',
                };
                const isActive = contributorsPeriod === period;
                return (
                  <button
                    key={period}
                    type="button"
                    onClick={() => setContributorsPeriod(period)}
                    className={`flex-1 py-1 px-2 text-[11px] font-semibold rounded-lg transition-all text-center ${
                      isActive
                        ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                        : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    {labels[period]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Content Area: Centered empty state or rankings list */}
          <div className="flex-1 flex flex-col justify-center py-5 min-h-[180px]">
            {isContributorsLoading && topContributors.length === 0 ? (
              <div className="divide-y divide-slate-50">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="py-2.5 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <Skeleton className="w-5 h-5 rounded-full" />
                      <Skeleton className="w-7 h-7 rounded-full" />
                      <Skeleton className="w-24 h-3.5" />
                    </div>
                    <Skeleton className="w-16 h-3.5" />
                  </div>
                ))}
              </div>
            ) : topContributors.length === 0 ? (
              <div className="py-6 px-4 text-center flex flex-col items-center justify-center">
                <div className="w-9 h-9 rounded-full bg-slate-50 border border-slate-100 flex items-center justify-center text-slate-400 mb-2">
                  <Trophy className="w-4 h-4 text-slate-300" />
                </div>
                <div className="text-xs font-bold text-slate-800">No Contributions Yet</div>
                <p className="text-[11px] text-slate-400 max-w-xs mx-auto mt-1 leading-relaxed">
                  Leaderboard rankings will appear once admins start getting businesses published on ZipBi.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-50">
                {topContributors.map((c) => {
                  const rankColors: Record<number, string> = {
                    1: 'bg-amber-50 text-amber-700 border-amber-300/80 font-bold',
                    2: 'bg-slate-100 text-slate-700 border-slate-300/80 font-bold',
                    3: 'bg-orange-50 text-orange-700 border-orange-300/80 font-bold',
                  };

                  return (
                    <div
                      key={c.admin_id}
                      className="py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/50 px-2 rounded-lg transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {/* Rank circle badge */}
                        <span
                          className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] border shrink-0 ${
                            rankColors[c.rank] || 'bg-slate-50 text-slate-500 border-slate-200'
                          }`}
                        >
                          {c.rank}
                        </span>

                        {/* Avatar */}
                        <div className="w-7 h-7 rounded-full bg-teal-50 border border-teal-200/80 text-teal-700 flex items-center justify-center text-xs font-bold shrink-0 overflow-hidden">
                          {c.avatar_url ? (
                            <img src={c.avatar_url} alt={c.admin_name} className="w-full h-full object-cover" />
                          ) : (
                            c.admin_name[0]?.toUpperCase() || 'A'
                          )}
                        </div>

                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-800 truncate">
                            {c.admin_name}
                          </div>
                          {c.email && (
                            <div className="text-[10px] text-slate-400 truncate">
                              {c.email}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="text-xs font-bold text-slate-900">{c.approved_count}</span>{' '}
                        <span className="text-[11px] text-slate-400 font-normal">
                          {c.approved_count === 1 ? 'approval' : 'approvals'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Footer: View All link on the bottom-right */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-end">
            <Link
              to="/super-admin/team"
              className="text-xs font-semibold text-teal-600 hover:text-teal-700 inline-flex items-center gap-1 group transition-colors"
            >
              <span>View All</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
        </Card>
      </div>

      {/* Row 3: Recent Activity & Business Status Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recent Activity (7 cols) */}
        <Card className="lg:col-span-7 p-6 flex flex-col justify-between">
          <div>
            {/* Header */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center">
                  <Activity className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Recent Activity
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Latest actions across the platform.
                  </p>
                </div>
              </div>
              <Link
                to="/super-admin/activity"
                className="text-xs font-semibold text-teal-600 hover:text-teal-700 flex items-center gap-1 group"
              >
                <span>View All Activity</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </div>

            {/* Activity Timeline List with non-blocking loader */}
            {isActivitiesLoading && recentActivities.length === 0 ? (
              <div className="mt-3 space-y-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="flex items-start gap-3">
                    <Skeleton className="w-7 h-7 rounded-full shrink-0" />
                    <div className="flex-1 space-y-1.5">
                      <Skeleton className="w-3/4 h-3.5" />
                      <Skeleton className="w-1/3 h-2.5" />
                    </div>
                  </div>
                ))}
              </div>
            ) : recentActivities.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                No recent activity recorded yet.
              </div>
            ) : (
              <div className="mt-3 space-y-4">
                {recentActivities.map((act) => (
                  <div key={act.id} className="flex items-start gap-3">
                    {getActivityIcon(act.action_type)}
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-slate-800 leading-snug">
                        {act.description}
                      </p>
                      <div className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-1.5">
                        {act.metadata?.business && (
                          <>
                            <span className="font-medium text-slate-600">{act.metadata.business}</span>
                            <span>•</span>
                          </>
                        )}
                        <span>{formatRelativeTime(act.created_at)}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>

        {/* Business Status Overview Donut Chart (5 cols) */}
        <Card className="lg:col-span-5 p-6 flex flex-col justify-between">
          <div>
            {/* Header */}
            <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
              <div className="w-8 h-8 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center">
                <Store className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Business Status Overview
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Distribution of all business listings.
                </p>
              </div>
            </div>

            {/* Donut Chart Component with non-blocking loader */}
            <div className="mt-4">
              {isMetricsLoading && !metrics ? (
                <div className="h-48 flex items-center justify-center">
                  <Skeleton className="w-36 h-36 rounded-full" />
                </div>
              ) : metrics ? (
                <StatusDonutChart
                  published={metrics.status_breakdown.published}
                  submitted={metrics.status_breakdown.submitted}
                  draft={metrics.status_breakdown.draft}
                  archived={metrics.status_breakdown.archived}
                  total={metrics.status_breakdown.total}
                />
              ) : (
                <div className="h-48 flex items-center justify-center text-xs text-slate-400">
                  Status data unavailable
                </div>
              )}
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
};
