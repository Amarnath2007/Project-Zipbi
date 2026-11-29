import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Plus, 
  Search, 
  MapPin, 
  Clock, 
  ChevronRight, 
  Edit3, 
  Trash2, 
  Send, 
  Eye, 
  AlertTriangle,
  Store,
  Layers
} from 'lucide-react';
import { useAuth } from '@/features/auth/AuthContext';
import { zipbiApi } from '@/lib/supabase/client';
import { useSyncListener } from '@/lib/hooks/useSyncListener';
import { queryCache } from '@/lib/cache/queryCache';
import { Business } from '@/types';
import { Card } from '@/components/shared/Card';
import { Button } from '@/components/shared/Button';
import { SearchInput } from '@/components/shared/SearchInput';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { TableSkeleton } from '@/components/shared/LoadingSkeleton';
import { EmptyState } from '@/components/shared/EmptyState';
import { useDebounce } from '@/lib/hooks/useDebounce';
import { formatRelativeTime } from '@/lib/utils/formatters';
import { Badge } from '@/components/shared/Badge';

export const MyListingsPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [businesses, setBusinesses] = useState<Business[]>(() => 
    queryCache.getImmediate<Business[]>(`normal_admin_biz_${user?.id}_all`) || []
  );
  const [isLoading, setIsLoading] = useState(businesses.length === 0);
  const [activeFilter, setActiveFilter] = useState<'all' | 'draft' | 'submitted' | 'published' | 'changes_requested' | 'reverification'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery, 300);

  // Dialog state
  const [deleteTarget, setDeleteTarget] = useState<Business | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const fetchListings = async () => {
    if (!user) return;
    try {
      setIsLoading(true);
      const data = await zipbiApi.getNormalAdminBusinesses(user.id);
      setBusinesses(data);
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchListings();
  }, [user?.id]);

  // Live real-time & cross-tab synchronization listener
  useSyncListener(fetchListings);

  // Compute status counts for the filter pills
  const counts = useMemo(() => {
    return {
      all: businesses.length,
      draft: businesses.filter(b => b.status === 'draft' && !b.review_notes).length,
      submitted: businesses.filter(b => b.status === 'submitted' && !b.reverification_required).length,
      published: businesses.filter(b => b.status === 'published').length,
      changes_requested: businesses.filter(b => b.status === 'draft' && Boolean(b.review_notes)).length,
      reverification: businesses.filter(b => Boolean(b.reverification_required)).length,
    };
  }, [businesses]);

  // Filter and search businesses
  const filteredBusinesses = useMemo(() => {
    return businesses.filter(b => {
      // 1. Status Filter
      if (activeFilter === 'draft') {
        if (b.status !== 'draft' || b.review_notes) return false;
      } else if (activeFilter === 'submitted') {
        if (b.status !== 'submitted' || b.reverification_required) return false;
      } else if (activeFilter === 'published') {
        if (b.status !== 'published') return false;
      } else if (activeFilter === 'changes_requested') {
        if (b.status !== 'draft' || !b.review_notes) return false;
      } else if (activeFilter === 'reverification') {
        if (!b.reverification_required) return false;
      }

      // 2. Search Query
      if (debouncedSearch.trim()) {
        const q = debouncedSearch.toLowerCase().trim();
        const matchesName = b.name.toLowerCase().includes(q);
        const matchesLoc = b.locality.toLowerCase().includes(q);
        const matchesCat = b.category.toLowerCase().includes(q);
        return matchesName || matchesLoc || matchesCat;
      }

      return true;
    });
  }, [businesses, activeFilter, debouncedSearch]);

  const handleDeleteDraft = async () => {
    if (!deleteTarget) return;
    try {
      setIsDeleting(true);
      await zipbiApi.deleteDraft(deleteTarget.id);
      setDeleteTarget(null);
      fetchListings();
    } catch (e) {
      console.error(e);
    } finally {
      setIsDeleting(false);
    }
  };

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
    <div className="space-y-5">
      {/* ========================================================================= */}
      {/* 1. TOP HEADER & ADD BUSINESS BUTTON                                      */}
      {/* ========================================================================= */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            My Listings
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Track and manage your business submissions.
          </p>
        </div>

        <Button
          onClick={() => navigate('/admin/businesses/new')}
          variant="primary"
          size="md"
          icon={<Plus className="w-4 h-4" />}
          className="bg-[#0D9488] hover:bg-[#0f766e] text-white font-bold rounded-xl self-start sm:self-auto shadow-xs"
        >
          Add Business
        </Button>
      </div>

      {/* ========================================================================= */}
      {/* 2. FILTER PILLS (HORIZONTAL SCROLL ON MOBILE)                            */}
      {/* ========================================================================= */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none text-xs">
        <button
          onClick={() => setActiveFilter('all')}
          className={`px-3.5 py-1.5 rounded-full font-bold whitespace-nowrap transition-all ${
            activeFilter === 'all'
              ? 'bg-[#0D9488] text-white shadow-xs'
              : 'bg-white text-slate-600 border border-slate-200/80 hover:bg-slate-50'
          }`}
        >
          All ({counts.all})
        </button>

        <button
          onClick={() => setActiveFilter('draft')}
          className={`px-3.5 py-1.5 rounded-full font-bold whitespace-nowrap transition-all ${
            activeFilter === 'draft'
              ? 'bg-[#0D9488] text-white shadow-xs'
              : 'bg-white text-slate-600 border border-slate-200/80 hover:bg-slate-50'
          }`}
        >
          Drafts ({counts.draft})
        </button>

        <button
          onClick={() => setActiveFilter('submitted')}
          className={`px-3.5 py-1.5 rounded-full font-bold whitespace-nowrap transition-all ${
            activeFilter === 'submitted'
              ? 'bg-[#0D9488] text-white shadow-xs'
              : 'bg-white text-slate-600 border border-slate-200/80 hover:bg-slate-50'
          }`}
        >
          Under Review ({counts.submitted})
        </button>

        <button
          onClick={() => setActiveFilter('published')}
          className={`px-3.5 py-1.5 rounded-full font-bold whitespace-nowrap transition-all ${
            activeFilter === 'published'
              ? 'bg-[#0D9488] text-white shadow-xs'
              : 'bg-white text-slate-600 border border-slate-200/80 hover:bg-slate-50'
          }`}
        >
          Published ({counts.published})
        </button>

        {counts.reverification > 0 && (
          <button
            onClick={() => setActiveFilter('reverification')}
            className={`px-3.5 py-1.5 rounded-full font-bold whitespace-nowrap transition-all ${
              activeFilter === 'reverification'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100'
            }`}
          >
            Reverification Required ({counts.reverification})
          </button>
        )}

        {counts.changes_requested > 0 && (
          <button
            onClick={() => setActiveFilter('changes_requested')}
            className={`px-3.5 py-1.5 rounded-full font-bold whitespace-nowrap transition-all ${
              activeFilter === 'changes_requested'
                ? 'bg-orange-600 text-white shadow-xs'
                : 'bg-orange-50 text-orange-800 border border-orange-200 hover:bg-orange-100'
            }`}
          >
            Changes Requested ({counts.changes_requested})
          </button>
        )}
      </div>

      {/* ========================================================================= */}
      {/* 3. SEARCH BAR                                                            */}
      {/* ========================================================================= */}
      <div className="relative">
        <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search by business name, locality or category..."
          className="w-full text-xs bg-white border border-slate-200/90 rounded-xl pl-9 pr-4 py-2.5 text-slate-800 placeholder-slate-400 focus:outline-none focus:border-teal-500 shadow-xs"
        />
      </div>

      {/* ========================================================================= */}
      {/* 4. CONTENT LIST: MOBILE CARDS & DESKTOP TABLE                            */}
      {/* ========================================================================= */}
      {isLoading && businesses.length === 0 ? (
        <TableSkeleton rows={5} />
      ) : filteredBusinesses.length === 0 ? (
        <Card className="p-8 text-center space-y-3">
          <Store className="w-10 h-10 mx-auto text-slate-300 stroke-1" />
          <h3 className="text-sm font-bold text-slate-800">No listings found</h3>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            {searchQuery 
              ? `No businesses matched "${searchQuery}". Try modifying your search or filter.`
              : 'You have not submitted any listings in this category yet.'}
          </p>
          <Button
            onClick={() => navigate('/admin/businesses/new')}
            variant="primary"
            size="md"
            icon={<Plus className="w-4 h-4" />}
            className="bg-[#0D9488] text-white font-bold rounded-xl"
          >
            Add New Business
          </Button>
        </Card>
      ) : (
        <>
          {/* A. MOBILE VIEW: INDIVIDUAL CARDS (Matches Mobile Mockup) */}
          <div className="md:hidden space-y-3">
            {filteredBusinesses.map((b) => (
              <div
                key={b.id}
                onClick={() => {
                  if (b.status === 'draft' && !b.review_notes) {
                    navigate(`/admin/businesses/new?edit=${b.id}`);
                  } else {
                    navigate(`/admin/listings/${b.id}`);
                  }
                }}
                className="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-xs flex items-center justify-between gap-3 cursor-pointer hover:border-slate-300 active:scale-[0.99] transition-all"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={b.cover_photo_url || 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=200'}
                    alt={b.name}
                    className="w-14 h-14 rounded-xl object-cover shrink-0 border border-slate-100 shadow-xs"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=200';
                    }}
                  />
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 truncate">
                      {b.name || 'Untitled Draft'}
                    </h3>
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-0.5 truncate">
                      <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                      <span>{b.locality || 'Coimbatore'}</span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      {getStatusBadge(b)}
                    </div>
                  </div>
                </div>

                <ChevronRight className="w-5 h-5 text-slate-300 shrink-0" />
              </div>
            ))}
          </div>

          {/* B. DESKTOP VIEW: CLEAN PROFESSIONAL TABLE */}
          <Card className="hidden md:block p-0 overflow-hidden border border-slate-200/80">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/70 border-b border-slate-100 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  <tr>
                    <th className="py-3.5 px-6">Business</th>
                    <th className="py-3.5 px-4">Location</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4">Last Updated</th>
                    <th className="py-3.5 px-6 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredBusinesses.map((biz) => (
                    <tr key={biz.id} className="hover:bg-slate-50/70 transition-colors">
                      {/* Business */}
                      <td className="py-3.5 px-6">
                        <div className="flex items-center gap-3">
                          <img
                            src={biz.cover_photo_url || 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=200'}
                            alt={biz.name}
                            className="w-10 h-10 rounded-xl object-cover shrink-0 border border-slate-200/80 shadow-xs"
                          />
                          <div>
                            <span 
                              onClick={() => {
                                if (biz.status === 'draft' && !biz.review_notes) {
                                  navigate(`/admin/businesses/new?edit=${biz.id}`);
                                } else {
                                  navigate(`/admin/listings/${biz.id}`);
                                }
                              }}
                              className="font-bold text-slate-900 hover:text-teal-600 cursor-pointer block truncate max-w-xs transition-colors"
                            >
                              {biz.name || 'Untitled Draft'}
                            </span>
                            <span className="text-[11px] text-slate-400">{biz.category}</span>
                          </div>
                        </div>
                      </td>

                      {/* Location */}
                      <td className="py-3.5 px-4 text-slate-600">
                        <div className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{biz.locality}</span>
                        </div>
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4">
                        {getStatusBadge(biz)}
                      </td>

                      {/* Last Updated */}
                      <td className="py-3.5 px-4 text-slate-500">
                        {biz.updated_at ? formatRelativeTime(biz.updated_at) : 'Recently'}
                      </td>

                      {/* Action */}
                      <td className="py-3.5 px-6 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {biz.status === 'draft' && !biz.review_notes ? (
                            <>
                              <button
                                onClick={() => navigate(`/admin/businesses/new?edit=${biz.id}`)}
                                className="text-teal-600 hover:text-teal-700 font-bold hover:underline"
                              >
                                Continue
                              </button>
                              <span className="text-slate-300">•</span>
                              <button
                                onClick={() => setDeleteTarget(biz)}
                                className="text-rose-500 hover:text-rose-600 font-bold hover:underline"
                              >
                                Delete
                              </button>
                            </>
                          ) : (
                            <button
                              onClick={() => navigate(`/admin/listings/${biz.id}`)}
                              className="text-teal-600 hover:text-teal-700 font-bold hover:underline flex items-center gap-0.5 ml-auto"
                            >
                              <span>View</span>
                              <ChevronRight className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      {/* Delete Draft Confirm Dialog */}
      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title="Delete Business Draft"
        description={`Are you sure you want to delete the draft "${deleteTarget?.name || 'Untitled Draft'}"? This action cannot be undone.`}
        confirmText="Delete Draft"
        variant="danger"
        isLoading={isDeleting}
        onConfirm={handleDeleteDraft}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
};
