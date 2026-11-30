import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  MapPin, 
  User, 
  ArrowRight
} from 'lucide-react';
import { zipbiApi } from '@/lib/supabase/client';
import { useSyncListener } from '@/lib/hooks/useSyncListener';
import { Business } from '@/types';
import { Card } from '@/components/shared/Card';
import { Button } from '@/components/shared/Button';
import { Badge } from '@/components/shared/Badge';
import { EmptyState } from '@/components/shared/EmptyState';
import { TableSkeleton } from '@/components/shared/LoadingSkeleton';
import { formatRelativeTime, formatPriceLevel } from '@/lib/utils/formatters';

export const ReviewQueuePage: React.FC = () => {
  const navigate = useNavigate();
  const [submissions, setSubmissions] = useState<Business[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchPending = useCallback(async () => {
    try {
      const data = await zipbiApi.getPendingReviews();
      setSubmissions(data);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPending();
  }, [fetchPending]);

  // Live real-time & cross-tab synchronization listener
  useSyncListener(fetchPending);

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">Review Queue</h2>
            <span className="bg-amber-100 text-amber-800 border border-amber-300 text-xs font-bold px-2.5 py-0.5 rounded-full">
              {submissions.length} Awaiting Approval
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Evaluate, request changes, or approve and publish business submissions from your admin team.
          </p>
        </div>
      </div>

      {/* Main Review Queue Card */}
      <Card className="p-0 overflow-hidden">
        {isLoading ? (
          <TableSkeleton rows={5} />
        ) : submissions.length === 0 ? (
          <EmptyState
            icon="inbox"
            title="All caught up!"
            description="There are no pending submissions awaiting review right now. All submitted listings have been reviewed."
          />
        ) : (
          <>
            {/* Mobile / Tablet Responsive Cards (< lg) */}
            <div className="block lg:hidden divide-y divide-slate-100">
              {submissions.map((biz) => (
                <div key={biz.id} className="p-4 sm:p-5 hover:bg-slate-50/50 transition-colors space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <img
                        src={biz.cover_photo_url}
                        alt={biz.name}
                        className="w-12 h-12 rounded-xl object-cover shrink-0 border border-slate-200/80 shadow-xs"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=200';
                        }}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => navigate(`/super-admin/reviews/${biz.id}`)}
                            className="font-bold text-slate-900 hover:text-teal-600 text-sm text-left truncate block transition-colors"
                          >
                            {biz.name}
                          </button>
                          {biz.reverification_required && (
                            <Badge variant="reverification_required" size="sm" />
                          )}
                        </div>
                        <div className="mt-1 flex items-center gap-2 flex-wrap">
                          {biz.price_level && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200/60">
                              {formatPriceLevel(biz.price_level)}
                            </span>
                          )}
                          <span className="text-[11px] text-slate-500 font-medium">
                            {biz.category}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs text-slate-600 pt-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{biz.locality}</span>
                    </div>
                    <div className="flex items-center gap-1.5 min-w-0">
                      <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{biz.created_by_name || 'Unknown Admin'}</span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-[11px] text-slate-400">
                      Submitted {biz.submitted_at ? formatRelativeTime(biz.submitted_at) : 'recently'}
                    </span>
                    <Button
                      size="sm"
                      onClick={() => navigate(`/super-admin/reviews/${biz.id}`)}
                      icon={<ArrowRight className="w-3.5 h-3.5" />}
                      className="bg-teal-700 hover:bg-teal-800 text-white font-medium shadow-xs"
                    >
                      Review
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop View Table (>= lg) */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left text-xs table-fixed">
                <thead className="bg-slate-50/70 border-b border-slate-100 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  <tr>
                    <th className="py-3.5 px-6 w-[36%] min-w-[300px]">Business</th>
                    <th className="py-3.5 px-4 w-[20%] min-w-[160px]">Location</th>
                    <th className="py-3.5 px-4 w-[16%] min-w-[130px]">Submitted By</th>
                    <th className="py-3.5 px-4 w-[14%] min-w-[120px]">Submission Date</th>
                    <th className="py-3.5 px-6 w-[14%] min-w-[120px] text-right">Review Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {submissions.map((biz) => (
                    <tr key={biz.id} className="hover:bg-slate-50/70 transition-colors h-[72px]">
                      {/* Business */}
                      <td className="py-3 px-6 align-middle">
                        <div className="flex items-center gap-3.5">
                          <img
                            src={biz.cover_photo_url}
                            alt={biz.name}
                            className="w-12 h-12 rounded-xl object-cover shrink-0 border border-slate-200/80 shadow-xs"
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=200';
                            }}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => navigate(`/super-admin/reviews/${biz.id}`)}
                                className="font-bold text-slate-900 hover:text-teal-600 text-sm text-left truncate block transition-colors"
                              >
                                {biz.name}
                              </button>
                              {biz.reverification_required && (
                                <Badge variant="reverification_required" size="sm" />
                              )}
                            </div>
                            <div className="mt-1 flex items-center gap-2">
                              {biz.price_level && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200/60">
                                  {formatPriceLevel(biz.price_level)}
                                </span>
                              )}
                              <span className="text-[11px] text-slate-400 truncate">{biz.category}</span>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Location */}
                      <td className="py-3 px-4 align-middle text-slate-600">
                        <div className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="font-semibold text-slate-800 truncate">{biz.locality}</span>
                        </div>
                        {biz.address && (
                          <div className="text-[11px] text-slate-400 truncate mt-0.5 max-w-[180px]">
                            {biz.address}
                          </div>
                        )}
                      </td>

                      {/* Submitted By */}
                      <td className="py-3 px-4 align-middle text-slate-600">
                        <div className="flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="font-medium truncate">{biz.created_by_name || 'Unknown Admin'}</span>
                        </div>
                      </td>

                      {/* Submission Date */}
                      <td className="py-3 px-4 align-middle text-slate-500 whitespace-nowrap">
                        {biz.submitted_at ? formatRelativeTime(biz.submitted_at) : 'Recently'}
                      </td>

                      {/* Action */}
                      <td className="py-3 px-6 align-middle text-right whitespace-nowrap">
                        <Button
                          size="sm"
                          onClick={() => navigate(`/super-admin/reviews/${biz.id}`)}
                          icon={<ArrowRight className="w-3.5 h-3.5" />}
                          className="bg-teal-700 hover:bg-teal-800 text-white font-medium shadow-xs"
                        >
                          Review
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>
    </div>
  );
};
