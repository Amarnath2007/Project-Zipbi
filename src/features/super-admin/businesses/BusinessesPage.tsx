import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Plus, 
  Filter, 
  MapPin, 
  User, 
  MoreVertical, 
  Eye, 
  Edit2, 
  Archive, 
  RotateCcw,
  SlidersHorizontal,
  X,
  Trash2,
  AlertTriangle,
  AlertCircle
} from 'lucide-react';
import { zipbiApi } from '@/lib/supabase/client';
import { Business, BusinessStatus, Admin } from '@/types';
import { Card } from '@/components/shared/Card';
import { Button } from '@/components/shared/Button';
import { Badge } from '@/components/shared/Badge';
import { Modal } from '@/components/shared/Modal';
import { SearchInput } from '@/components/shared/SearchInput';
import { Pagination } from '@/components/shared/Pagination';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { TableSkeleton } from '@/components/shared/LoadingSkeleton';
import { EmptyState } from '@/components/shared/EmptyState';
import { formatDate } from '@/lib/utils/formatters';
import { useDebounce } from '@/lib/hooks/useDebounce';

export const BusinessesPage: React.FC = () => {
  const navigate = useNavigate();

  // State
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [statusCounts, setStatusCounts] = useState({
    all: 0,
    draft: 0,
    submitted: 0,
    published: 0,
    archived: 0,
  });
  const [activeTab, setActiveTab] = useState<BusinessStatus | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [selectedLocality, setSelectedLocality] = useState<string>('');
  const [selectedAdmin, setSelectedAdmin] = useState<string>('');
  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
  const [adminsList, setAdminsList] = useState<Admin[]>([]);

  // Pagination & Loading
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [isLoading, setIsLoading] = useState(true);

  // Dialog state
  const [actionTarget, setActionTarget] = useState<Business | null>(null);
  const [confirmType, setConfirmType] = useState<'archive' | 'restore' | 'delete' | null>(null);
  const [isActionLoading, setIsActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Action Menu dropdown state per row
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);

  // Debounce search query by 300ms to eliminate keystroke query spam
  const debouncedSearch = useDebounce(searchQuery, 300);

  const fetchStatusCounts = async () => {
    try {
      const counts = await zipbiApi.getBusinessStatusCounts();
      setStatusCounts(counts);
    } catch (err) {
      console.error('Error fetching status counts:', err);
    }
  };

  const fetchBusinesses = async () => {
    try {
      setIsLoading(true);
      const res = await zipbiApi.getBusinesses({
        status: activeTab,
        search: debouncedSearch,
        category: selectedCategory || undefined,
        locality: selectedLocality || undefined,
        adminId: selectedAdmin || undefined,
        page: currentPage,
        pageSize: 10,
        sortBy: 'created_at',
        sortOrder: 'desc',
      });

      setBusinesses(res.data);
      setTotalItems(res.total);
      setTotalPages(res.totalPages);
    } catch (err) {
      console.error('Error fetching businesses:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    zipbiApi.getAdmins().then(setAdminsList);
    fetchStatusCounts();
  }, []);

  // Reset to page 1 whenever filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch, selectedCategory, selectedLocality, selectedAdmin, activeTab]);

  useEffect(() => {
    fetchBusinesses();
  }, [activeTab, debouncedSearch, selectedCategory, selectedLocality, selectedAdmin, currentPage]);

  const handleArchive = async () => {
    if (!actionTarget) return;
    try {
      setIsActionLoading(true);
      await zipbiApi.archiveBusiness(actionTarget.id);
      setConfirmType(null);
      setActionTarget(null);
      await Promise.all([fetchBusinesses(), fetchStatusCounts()]);
    } catch (err) {
      console.error(err);
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleRestore = async () => {
    if (!actionTarget) return;
    try {
      setIsActionLoading(true);
      await zipbiApi.restoreBusiness(actionTarget.id);
      setConfirmType(null);
      setActionTarget(null);
      await Promise.all([fetchBusinesses(), fetchStatusCounts()]);
    } catch (err) {
      console.error(err);
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!actionTarget) return;
    try {
      setIsActionLoading(true);
      setActionError(null);
      await zipbiApi.deleteBusinessPermanently(actionTarget.id);
      setConfirmType(null);
      setActionTarget(null);
      await Promise.all([fetchBusinesses(), fetchStatusCounts()]);
    } catch (err: any) {
      console.error('[handleDelete] Failed to delete business:', err);
      setActionError(err.message || 'Failed to permanently delete business.');
    } finally {
      setIsActionLoading(false);
    }
  };

  const localities = [
    'RS Puram', 
    'Gandhipuram', 
    'Peelamedu', 
    'Race Course', 
    'Saibaba Colony', 
    'Ramanathapuram', 
    'Saravanampatti',
    'Town Hall'
  ];

  const categories = [
    'Cafe', 
    'Bakery', 
    'Coffee Roastery', 
    'Bistro', 
    'Dessert Parlour'
  ];

  const hasActiveFilters = Boolean(selectedCategory || selectedLocality || selectedAdmin);

  return (
    <div className="space-y-6">
      {/* Top Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Businesses</h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Manage all café and restaurant listings on ZipBi.
          </p>
        </div>

        <Button
          onClick={() => navigate('/super-admin/businesses/new')}
          icon={<Plus className="w-4 h-4" />}
          className="bg-teal-700 hover:bg-teal-800"
        >
          Add Business
        </Button>
      </div>

      {/* Status Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200/90 pb-px overflow-x-auto">
        {[
          { key: 'all', label: 'All', count: statusCounts.all },
          { key: 'draft', label: 'Drafts', count: statusCounts.draft },
          { key: 'submitted', label: 'Submitted', count: statusCounts.submitted },
          { key: 'published', label: 'Published', count: statusCounts.published },
          { key: 'archived', label: 'Archived', count: statusCounts.archived },
        ].map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => {
                setActiveTab(tab.key as any);
                setCurrentPage(1);
              }}
              className={`flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-all whitespace-nowrap ${
                isActive
                  ? 'border-teal-600 text-teal-800'
                  : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`text-[11px] px-2 py-0.5 rounded-full font-bold ${
                  isActive
                    ? 'bg-teal-100 text-teal-800'
                    : 'bg-slate-100 text-slate-500'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search & Filter Toolbar */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row items-center gap-3">
          <SearchInput
            value={searchQuery}
            onChangeValue={(v) => {
              setSearchQuery(v);
              setCurrentPage(1);
            }}
            placeholder="Search by business name, locality, or category..."
            className="flex-1 w-full"
          />

          <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
            <Button
              variant={isFilterPanelOpen || hasActiveFilters ? 'primary' : 'secondary'}
              size="md"
              onClick={() => setIsFilterPanelOpen(!isFilterPanelOpen)}
              icon={<SlidersHorizontal className="w-4 h-4" />}
              className={hasActiveFilters ? 'bg-teal-700' : ''}
            >
              <span>Filters</span>
              {hasActiveFilters && (
                <span className="w-2 h-2 rounded-full bg-white ml-1" />
              )}
            </Button>

            {hasActiveFilters && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSelectedCategory('');
                  setSelectedLocality('');
                  setSelectedAdmin('');
                }}
                className="text-xs text-slate-500 hover:text-slate-700"
              >
                Reset
              </Button>
            )}
          </div>
        </div>

        {/* Compact Collapsible Filter Panel */}
        {isFilterPanelOpen && (
          <Card className="p-4 bg-slate-50/70 border border-slate-200/90 animate-fade-in">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {/* Category Filter */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Category
                </label>
                <select
                  value={selectedCategory}
                  onChange={(e) => {
                    setSelectedCategory(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-700 focus:outline-none focus:border-teal-500"
                >
                  <option value="">All Categories</option>
                  {categories.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              {/* Locality Filter */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Locality (Coimbatore)
                </label>
                <select
                  value={selectedLocality}
                  onChange={(e) => {
                    setSelectedLocality(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-700 focus:outline-none focus:border-teal-500"
                >
                  <option value="">All Localities</option>
                  {localities.map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
              </div>

              {/* Admin Filter */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Created By Admin
                </label>
                <select
                  value={selectedAdmin}
                  onChange={(e) => {
                    setSelectedAdmin(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-700 focus:outline-none focus:border-teal-500"
                >
                  <option value="">All Admins</option>
                  {adminsList.map((a) => (
                    <option key={a.id} value={a.id}>{a.full_name} ({a.role})</option>
                  ))}
                </select>
              </div>
            </div>
          </Card>
        )}
      </div>

      {/* Main Table Card */}
      <Card className="p-0 overflow-hidden">
        {isLoading ? (
          <TableSkeleton rows={8} />
        ) : businesses.length === 0 ? (
          <EmptyState
            icon="store"
            title="No businesses found"
            description={searchQuery || hasActiveFilters 
              ? "No business listings matched your search criteria. Try modifying your filters." 
              : "No businesses added yet. Start by creating the first business listing."}
            actionLabel="Add Business"
            onAction={() => navigate('/super-admin/businesses/new')}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/70 border-b border-slate-100 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                <tr>
                  <th className="py-3.5 px-5">Business</th>
                  <th className="py-3.5 px-4">Category</th>
                  <th className="py-3.5 px-4">Location</th>
                  <th className="py-3.5 px-4">Created By</th>
                  <th className="py-3.5 px-4">Created Date</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {businesses.map((biz) => (
                  <tr key={biz.id} className="hover:bg-slate-50/60 transition-colors">
                    {/* Business Name & thumbnail */}
                    <td className="py-3.5 px-5">
                      <div className="flex items-center gap-3">
                        <img
                          src={biz.cover_photo_url}
                          alt={biz.name}
                          className="w-10 h-10 rounded-xl object-cover shrink-0 border border-slate-200/80 shadow-xs"
                          onError={(e) => {
                            (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=200';
                          }}
                        />
                        <div className="min-w-0">
                          <button
                            onClick={() => navigate(`/super-admin/businesses/${biz.id}`)}
                            className="font-bold text-slate-900 hover:text-teal-600 truncate block text-left text-xs sm:text-sm transition-colors"
                          >
                            {biz.name}
                          </button>
                          <div className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-1.5">
                            <span className="font-semibold text-teal-700">{biz.price_level}</span>
                            <span>•</span>
                            <span>{biz.phone || 'No phone'}</span>
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Category */}
                    <td className="py-3.5 px-4 text-slate-700 font-medium">
                      {biz.category}
                    </td>

                    {/* Location */}
                    <td className="py-3.5 px-4 text-slate-600">
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="font-medium text-slate-800">{biz.locality}</span>
                      </div>
                      <div className="text-[11px] text-slate-400 truncate max-w-xs mt-0.5">
                        {biz.address}
                      </div>
                    </td>

                    {/* Created By */}
                    <td className="py-3.5 px-4 text-slate-600">
                      <div className="flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{biz.created_by_name || 'Admin'}</span>
                      </div>
                    </td>

                    {/* Created Date */}
                    <td className="py-3.5 px-4 text-slate-500 whitespace-nowrap">
                      {formatDate(biz.created_at)}
                    </td>

                    {/* Status Badge */}
                    <td className="py-3.5 px-4">
                      <Badge variant={biz.is_archived ? 'archived' : biz.status} />
                    </td>

                    {/* Actions Menu */}
                    <td className="py-3.5 px-5 text-right relative">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => navigate(`/super-admin/businesses/${biz.id}`)}
                          className="p-1.5 text-slate-500 hover:text-teal-600 hover:bg-slate-100 rounded-lg transition-colors"
                          title="View Details"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => navigate(`/super-admin/businesses/${biz.id}?edit=true`)}
                          className="p-1.5 text-slate-500 hover:text-teal-600 hover:bg-slate-100 rounded-lg transition-colors"
                          title="Edit"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>

                        {biz.is_archived || biz.status === 'archived' ? (
                          <button
                            onClick={() => {
                              setActionTarget(biz);
                              setConfirmType('restore');
                            }}
                            className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                            title="Restore Business"
                          >
                            <RotateCcw className="w-4 h-4" />
                          </button>
                        ) : (
                          <button
                            onClick={() => {
                              setActionTarget(biz);
                              setConfirmType('archive');
                            }}
                            className="p-1.5 text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
                            title="Archive Business"
                          >
                            <Archive className="w-4 h-4" />
                          </button>
                        )}

                        {/* Permanently Delete Action */}
                        <button
                          onClick={() => {
                            setActionTarget(biz);
                            setConfirmType('delete');
                            setActionError(null);
                          }}
                          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                          title="Permanently Delete Business"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination footer */}
        <div className="p-4">
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={totalItems}
            pageSize={10}
            onPageChange={setCurrentPage}
          />
        </div>
      </Card>

      {/* Confirmation Dialog for Archiving */}
      <ConfirmDialog
        isOpen={confirmType === 'archive'}
        onClose={() => {
          setConfirmType(null);
          setActionTarget(null);
        }}
        onConfirm={handleArchive}
        title="Archive Business Listing"
        description={`Are you sure you want to archive "${actionTarget?.name}"? Archived listings will be hidden immediately from the public directory.`}
        confirmText="Archive Listing"
        variant="warning"
        isLoading={isActionLoading}
      />

      {/* Confirmation Dialog for Restoring */}
      <ConfirmDialog
        isOpen={confirmType === 'restore'}
        onClose={() => {
          setConfirmType(null);
          setActionTarget(null);
        }}
        onConfirm={handleRestore}
        title="Restore Business Listing"
        description={`Restore "${actionTarget?.name}" back to the active directory?`}
        confirmText="Restore Listing"
        variant="success"
        isLoading={isActionLoading}
      />

      {/* Strong Irreversible Confirmation Dialog for Permanent Deletion */}
      <Modal
        isOpen={confirmType === 'delete'}
        onClose={() => {
          if (!isActionLoading) {
            setConfirmType(null);
            setActionTarget(null);
            setActionError(null);
          }
        }}
        maxWidth="md"
      >
        <div className="p-2 space-y-4 text-left">
          <div className="flex items-start gap-3">
            <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0 border border-rose-200">
              <Trash2 className="w-6 h-6 stroke-[2]" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 tracking-tight">
                Permanently Delete Business?
              </h3>
              <p className="text-xs text-rose-600 font-semibold mt-0.5 flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>This action is permanent and completely irreversible</span>
              </p>
            </div>
          </div>

          <div className="bg-rose-50/60 border border-rose-200/90 rounded-2xl p-4 space-y-2 text-xs">
            <p className="text-slate-800">
              You are about to permanently delete <strong>"{actionTarget?.name}"</strong> ({actionTarget?.locality}).
            </p>
            <p className="text-slate-600 leading-relaxed">
              This will immediately and permanently erase:
            </p>
            <ul className="list-disc pl-4 space-y-1 text-slate-700 font-medium">
              <li>All business profile information & address data</li>
              <li>All submitted menu categories and item records</li>
              <li>PDF menu references and associated uploads</li>
              <li>Review feedback, notifications, and pending tasks</li>
            </ul>
          </div>

          {actionError && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
              <span className="font-medium">{actionError}</span>
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-3">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setConfirmType(null);
                setActionTarget(null);
                setActionError(null);
              }}
              disabled={isActionLoading}
              className="rounded-xl"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={handleDelete}
              isLoading={isActionLoading}
              icon={<Trash2 className="w-4 h-4" />}
              className="bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl shadow-xs"
            >
              Permanently Delete
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
