import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { 
  ArrowLeft, 
  Store, 
  MapPin, 
  Phone, 
  Clock, 
  UtensilsCrossed, 
  Image as ImageIcon, 
  History, 
  Plus, 
  Trash2, 
  Edit2, 
  AlertCircle,
  ExternalLink,
  Archive,
  RotateCcw,
  FileText,
  AlertTriangle,
  RefreshCw,
  User,
  Calendar
} from 'lucide-react';
import { zipbiApi } from '@/lib/supabase/client';
import { Business, MenuCategory, MenuItem, ActivityLog, FoodType } from '@/types';
import { Card } from '@/components/shared/Card';
import { Button } from '@/components/shared/Button';
import { Badge } from '@/components/shared/Badge';
import { Modal } from '@/components/shared/Modal';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { LocationPickerMap } from '@/components/map/LocationPickerMap';
import { parseGoogleDriveUrl, validateImageUrl } from '@/lib/utils/gdrive';
import { formatDateTime, formatDate, formatPriceLevel, getDisplayTimings } from '@/lib/utils/formatters';

export const BusinessDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [business, setBusiness] = useState<Business | null>(null);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [activeTab, setActiveTab] = useState<'overview' | 'menu' | 'photos' | 'activity'>('overview');
  const [isLoading, setIsLoading] = useState(true);

  // Menu Modal State
  const [isAddCatModalOpen, setIsAddCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [isAddItemModalOpen, setIsAddItemModalOpen] = useState(false);
  const [selectedCatId, setSelectedCatId] = useState<string>('');
  const [itemForm, setItemForm] = useState({
    name: '',
    description: '',
    price: 150,
    food_type: 'veg' as FoodType,
    is_available: true,
  });

  // Replace Photo State
  const [isReplacePhotoModalOpen, setIsReplacePhotoModalOpen] = useState(false);
  const [newPhotoUrl, setNewPhotoUrl] = useState('');
  const [isPhotoValidating, setIsPhotoValidating] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  // Archive Confirm State
  const [isArchiveConfirmOpen, setIsArchiveConfirmOpen] = useState(false);

  // Permanent Deletion State
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Drive Archival Retry State
  const [isRetryingArchival, setIsRetryingArchival] = useState(false);
  const [archivalError, setArchivalError] = useState<string | null>(null);

  const handleRetryArchival = async () => {
    if (!business) return;
    try {
      setIsRetryingArchival(true);
      setArchivalError(null);
      await zipbiApi.retryDriveArchival(business.id);
      await loadAllData();
    } catch (err: any) {
      setArchivalError(err.message || 'Failed to retry Google Drive archival.');
    } finally {
      setIsRetryingArchival(false);
    }
  };

  const handleDeletePermanently = async () => {
    if (!business) return;
    try {
      setIsDeleting(true);
      setDeleteError(null);
      await zipbiApi.deleteBusinessPermanently(business.id);
      setIsDeleteModalOpen(false);
      navigate('/super-admin/businesses');
    } catch (err: any) {
      console.error('[handleDeletePermanently] Failed to delete business:', err);
      setDeleteError(err.message || 'Failed to permanently delete business');
    } finally {
      setIsDeleting(false);
    }
  };

  const loadAllData = useCallback(async () => {
    if (!id) return;
    try {
      setIsLoading(true);
      const [biz, cats, logs] = await Promise.all([
        zipbiApi.getBusinessById(id),
        zipbiApi.getMenuCategories(id),
        zipbiApi.getRecentActivities(20, { businessId: id }),
      ]);

      if (!biz) {
        navigate('/super-admin/businesses');
        return;
      }
      setBusiness(biz);
      setCategories(cats);
      setActivityLogs(logs);
      if (cats.length > 0 && !selectedCatId) {
        setSelectedCatId(cats[0].id);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  }, [id, navigate, selectedCatId]);

  useEffect(() => {
    loadAllData();
  }, [loadAllData]);

  // Handle Add Category
  const handleCreateCategory = async () => {
    if (!newCatName.trim() || !business) return;
    try {
      const created = await zipbiApi.createMenuCategory(business.id, newCatName.trim());
      setCategories([...categories, { ...created, items: [] }]);
      setSelectedCatId(created.id);
      setNewCatName('');
      setIsAddCatModalOpen(false);
    } catch (err) {
      console.error(err);
    }
  };

  // Handle Delete Category
  const handleDeleteCategory = async (catId: string) => {
    if (!confirm('Are you sure you want to delete this category and all its items?')) return;
    try {
      await zipbiApi.deleteMenuCategory(catId);
      const updated = categories.filter(c => c.id !== catId);
      setCategories(updated);
      if (selectedCatId === catId && updated.length > 0) {
        setSelectedCatId(updated[0].id);
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Handle Add Menu Item
  const handleCreateMenuItem = async () => {
    if (!itemForm.name.trim() || !selectedCatId || !business) return;
    try {
      const created = await zipbiApi.createMenuItem({
        business_id: business.id,
        category_id: selectedCatId,
        name: itemForm.name.trim(),
        description: itemForm.description.trim(),
        price: itemForm.price,
        food_type: itemForm.food_type,
        is_available: itemForm.is_available,
        display_order: 0,
      });

      const updated = categories.map(c => {
        if (c.id === selectedCatId) {
          return {
            ...c,
            items: [...(c.items || []), created],
          };
        }
        return c;
      });
      setCategories(updated);
      setIsAddItemModalOpen(false);
      setItemForm({ name: '', description: '', price: 150, food_type: 'veg', is_available: true });
    } catch (err) {
      console.error(err);
    }
  };

  // Toggle Item Availability
  const handleToggleItemAvailability = async (catId: string, item: MenuItem) => {
    try {
      const updatedItem = await zipbiApi.updateMenuItem(item.id, {
        is_available: !item.is_available,
      });
      setCategories(categories.map(c => {
        if (c.id === catId) {
          return {
            ...c,
            items: c.items?.map(i => i.id === item.id ? updatedItem : i),
          };
        }
        return c;
      }));
    } catch (err) {
      console.error(err);
    }
  };

  // Delete Item
  const handleDeleteItem = async (catId: string, itemId: string) => {
    try {
      await zipbiApi.deleteMenuItem(itemId);
      setCategories(categories.map(c => {
        if (c.id === catId) {
          return {
            ...c,
            items: c.items?.filter(i => i.id !== itemId),
          };
        }
        return c;
      }));
    } catch (err) {
      console.error(err);
    }
  };

  // Replace Cover Photo
  const handleReplacePhoto = async () => {
    if (!newPhotoUrl.trim() || !business) return;
    setIsPhotoValidating(true);
    setPhotoError(null);

    const parseResult = parseGoogleDriveUrl(newPhotoUrl.trim());
    if (!parseResult.isValid || !parseResult.directUrl) {
      setPhotoError(parseResult.error || 'Invalid link format.');
      setIsPhotoValidating(false);
      return;
    }

    const canLoad = await validateImageUrl(parseResult.directUrl);
    if (!canLoad) {
      setPhotoError('Image failed to load. Please make sure the link sharing setting is set to "Anyone with the link can view".');
      setIsPhotoValidating(false);
      return;
    }

    try {
      const updated = await zipbiApi.updateBusiness(business.id, {
        cover_photo_url: parseResult.directUrl,
        cover_photo_drive_id: parseResult.fileId,
      });
      setBusiness(updated);
      setIsReplacePhotoModalOpen(false);
      setNewPhotoUrl('');
    } catch (err) {
      console.error(err);
    } finally {
      setIsPhotoValidating(false);
    }
  };

  if (isLoading || !business) {
    return (
      <div className="flex items-center justify-center p-20">
        <div className="w-8 h-8 border-3 border-teal-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      {/* Top Header & Breadcrumb */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <Link
          to="/super-admin/businesses"
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Businesses Directory</span>
        </Link>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => navigate(`/super-admin/businesses/${business.id}/edit`)}
            icon={<Edit2 className="w-3.5 h-3.5 text-teal-600" />}
            className="text-teal-700 bg-teal-50/60 hover:bg-teal-100/60 border-teal-200 font-semibold"
          >
            Edit Business
          </Button>

          {business.status === 'submitted' && (
            <Button
              size="sm"
              onClick={() => navigate(`/super-admin/reviews/${business.id}`)}
              className="bg-amber-600 hover:bg-amber-700"
            >
              Go to Review Queue
            </Button>
          )}

          {business.is_archived ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={async () => {
                await zipbiApi.restoreBusiness(business.id);
                loadAllData();
              }}
              icon={<RotateCcw className="w-3.5 h-3.5 text-emerald-600" />}
            >
              Restore Business
            </Button>
          ) : (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setIsArchiveConfirmOpen(true)}
              icon={<Archive className="w-3.5 h-3.5 text-amber-600" />}
              className="text-amber-700 hover:bg-amber-50"
            >
              Archive
            </Button>
          )}

          {/* Permanently Delete Button */}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setIsDeleteModalOpen(true);
              setDeleteError(null);
            }}
            icon={<Trash2 className="w-3.5 h-3.5 text-rose-600" />}
            className="text-rose-600 hover:bg-rose-50 border-rose-200"
          >
            Delete
          </Button>
        </div>
      </div>

      {/* Hero Business Header Card */}
      <Card className="p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <img
              src={business.cover_photo_url}
              alt={business.name}
              className="w-16 h-16 rounded-2xl object-cover shrink-0 border border-slate-200/90 shadow-xs"
              onError={(e) => {
                (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=200';
              }}
            />
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-xl font-bold text-slate-900">{business.name}</h2>
                {business.reverification_required ? (
                  <Badge variant="reverification_required" />
                ) : (
                  <Badge variant={business.is_archived ? 'archived' : business.status} />
                )}
              </div>
              <div className="text-xs text-slate-500 mt-1 flex items-center gap-2">
                <span className="font-semibold text-teal-700">{business.category}</span>
                {business.price_level && (
                  <>
                    <span>•</span>
                    <span className="font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded text-[11px]">
                      {formatPriceLevel(business.price_level)}
                    </span>
                  </>
                )}
                <span>•</span>
                <span>{business.locality}, Coimbatore</span>
              </div>
            </div>
          </div>
        </div>

        {/* 4 Tabs: Overview, Menu, Photos, Activity */}
        <div className="flex items-center gap-2 border-b border-slate-200/80 mt-6 -mx-6 px-6 overflow-x-auto">
          {[
            { key: 'overview', label: 'Overview', icon: Store },
            { key: 'menu', label: `Menu (${categories.reduce((a, c) => a + (c.items?.length || 0), 0)})`, icon: UtensilsCrossed },
            { key: 'photos', label: 'Photos', icon: ImageIcon },
            { key: 'activity', label: `Activity (${activityLogs.length})`, icon: History },
          ].map((t) => {
            const Icon = t.icon;
            const isActive = activeTab === t.key;
            return (
              <button
                key={t.key}
                onClick={() => setActiveTab(t.key as any)}
                className={`flex items-center gap-2 px-4 py-3 text-xs font-semibold border-b-2 transition-all whitespace-nowrap ${
                  isActive
                    ? 'border-teal-600 text-teal-800'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-teal-600' : 'text-slate-400'}`} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </Card>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-fade-in">
          <div className="lg:col-span-7 space-y-6">
            <Card className="p-6 space-y-4">
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                Business Description & Details
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-100">
                {business.description || 'No description provided.'}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 text-xs">
                <div>
                  <span className="text-slate-400 font-semibold block mb-1">Locality & Address:</span>
                  <div className="flex items-start gap-1.5 text-slate-800">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                    <span>{business.address ? `${business.address} (${business.locality})` : `${business.locality}, Coimbatore`}</span>
                  </div>
                </div>

                <div>
                  <span className="text-slate-400 font-semibold block mb-1">Phone Number:</span>
                  <div className="flex items-center gap-1.5 text-slate-800">
                    <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{business.phone || 'None'}</span>
                  </div>
                </div>

                <div>
                  <span className="text-slate-400 font-semibold block mb-1">Created By:</span>
                  <div className="flex items-center gap-1.5 text-slate-800">
                    <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="font-semibold text-slate-900">{business.created_by_name || 'Unknown Admin'}</span>
                  </div>
                </div>

                <div>
                  <span className="text-slate-400 font-semibold block mb-1">Created Date:</span>
                  <div className="flex items-center gap-1.5 text-slate-800">
                    <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{formatDate(business.created_at)}</span>
                  </div>
                </div>
              </div>

              {business.menu_pdf_drive_link && (
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between bg-teal-50/50 p-3 rounded-xl border border-teal-100">
                  <div className="flex items-center gap-2.5">
                    <FileText className="w-4 h-4 text-teal-600 shrink-0" />
                    <span className="text-xs font-semibold text-teal-900">Google Drive Menu Card attached</span>
                  </div>
                  <a
                    href={business.menu_pdf_drive_link}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-bold text-teal-700 hover:text-teal-800"
                  >
                    <span>View PDF</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}
            </Card>

            {/* Shop Timings & Operating Hours */}
            <Card className="p-6 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-teal-600" />
                  <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                    Shop Timings & Operating Hours
                  </h3>
                </div>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-teal-50 text-teal-800 border border-teal-200 flex items-center gap-1.5">
                  <Clock className="w-3 h-3 text-teal-600" />
                  <span>{getDisplayTimings(business)}</span>
                </span>
              </div>

              <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold text-slate-900 block">General Operating Hours</span>
                  <p className="text-[11px] text-slate-400 mt-0.5">Applied generally across daily café operations</p>
                </div>
                <span className="text-sm font-extrabold text-teal-800 bg-white px-3.5 py-1.5 rounded-lg border border-slate-200/90 shadow-2xs self-start sm:self-auto">
                  {getDisplayTimings(business)}
                </span>
              </div>
            </Card>
          </div>

          <div className="lg:col-span-5 space-y-6">
            <Card className="p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                  Location Map
                </h3>
                <span className="text-[11px] font-mono text-slate-400">
                  {business.latitude.toFixed(4)}, {business.longitude.toFixed(4)}
                </span>
              </div>

              <LocationPickerMap
                latitude={business.latitude}
                longitude={business.longitude}
                interactive={false}
                height="240px"
              />

              {business.google_maps_url && (
                <a
                  href={business.google_maps_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs text-teal-600 hover:text-teal-700 font-semibold mt-1"
                >
                  <span>Open in Google Maps</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </Card>
          </div>
        </div>
      )}

      {/* TAB 2: MENU (FULL CRUD) */}
      {activeTab === 'menu' && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 animate-fade-in">
          {/* Categories Sidebar */}
          <div className="md:col-span-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                Categories
              </span>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setIsAddCatModalOpen(true)}
                icon={<Plus className="w-3.5 h-3.5" />}
              >
                Add Category
              </Button>
            </div>

            <div className="space-y-1.5">
              {categories.map((cat) => {
                const isSelected = cat.id === selectedCatId;
                return (
                  <div
                    key={cat.id}
                    onClick={() => setSelectedCatId(cat.id)}
                    className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer transition-all ${
                      isSelected
                        ? 'bg-teal-700 text-white shadow-xs'
                        : 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-200'
                    }`}
                  >
                    <span>{cat.name}</span>
                    <div className="flex items-center gap-2">
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                        isSelected ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                      }`}>
                        {cat.items?.length || 0}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteCategory(cat.id);
                        }}
                        className={`p-1 rounded ${isSelected ? 'text-white hover:bg-white/20' : 'text-slate-400 hover:text-rose-500'}`}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Items Table */}
          <div className="md:col-span-8 bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  {categories.find(c => c.id === selectedCatId)?.name || 'Select Category'}
                </h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  Manage menu items, prices, and stock availability
                </p>
              </div>

              {selectedCatId && (
                <Button
                  size="sm"
                  onClick={() => setIsAddItemModalOpen(true)}
                  icon={<Plus className="w-3.5 h-3.5" />}
                >
                  Add Item
                </Button>
              )}
            </div>

            {/* Items */}
            {categories.find(c => c.id === selectedCatId)?.items?.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">
                No items in this category. Click "+ Add Item" above.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {categories.find(c => c.id === selectedCatId)?.items?.map((item) => (
                  <div key={item.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-900">{item.name}</span>
                        <Badge variant={item.food_type} size="sm" />
                        {!item.is_available && (
                          <span className="text-[10px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded font-medium">
                            Unavailable
                          </span>
                        )}
                      </div>
                      {item.description && (
                        <p className="text-[11px] text-slate-400 mt-0.5">{item.description}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-bold text-slate-900">₹{item.price}</span>

                      {/* Availability toggle */}
                      <button
                        type="button"
                        onClick={() => handleToggleItemAvailability(selectedCatId, item)}
                        className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border transition-colors ${
                          item.is_available
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                            : 'bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200'
                        }`}
                      >
                        {item.is_available ? 'Available' : 'Out of Stock'}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteItem(selectedCatId, item.id)}
                        className="text-slate-400 hover:text-rose-500 p-1 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: PHOTOS & MEDIA */}
      {activeTab === 'photos' && (
        <div className="space-y-6 max-w-3xl animate-fade-in">
          {/* Cover Photo & Optimized WebP Variants */}
          <Card className="p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Cover Photo & Optimized Variants</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Optimized WebP images generated for responsive public delivery
                </p>
              </div>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setIsReplacePhotoModalOpen(true)}
              >
                Replace Photo
              </Button>
            </div>

            <div className="rounded-2xl overflow-hidden border border-slate-200 shadow-xs relative bg-slate-50 aspect-video max-h-80">
              <img
                src={business.cover_photo_url}
                alt={business.name}
                className="w-full h-full object-cover"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-xl space-y-1">
                <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">Thumbnail (320px)</span>
                <p className="text-xs font-mono text-slate-700 truncate">
                  {business.cover_image_public_320_path ? '✓ Ready (WebP)' : 'Legacy URL'}
                </p>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-xl space-y-1">
                <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">Card (640px)</span>
                <p className="text-xs font-mono text-slate-700 truncate">
                  {business.cover_image_public_640_path ? '✓ Ready (WebP)' : 'Legacy URL'}
                </p>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-xl space-y-1">
                <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">Detail (1200px)</span>
                <p className="text-xs font-mono text-slate-700 truncate">
                  {business.cover_image_public_1200_path ? '✓ Ready (WebP)' : 'Legacy URL'}
                </p>
              </div>
            </div>

            <div className="text-xs text-slate-500 pt-1">
              <span className="font-semibold text-slate-700">Public Live URL: </span>
              <a
                href={business.cover_photo_url}
                target="_blank"
                rel="noreferrer"
                className="text-teal-600 hover:underline break-all"
              >
                {business.cover_photo_url}
              </a>
            </div>
          </Card>

          {/* PDF Menu Card (if attached) */}
          {(business.menu_pdf_public_path || business.menu_pdf_drive_link || business.menu_pdf_storage_path) && (
            <Card className="p-6 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Official PDF Menu Card</h3>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0 border border-rose-200">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-slate-800">
                      {business.name} Menu Card (PDF)
                    </h4>
                    <p className="text-[11px] text-slate-400 font-mono mt-0.5">
                      {business.menu_pdf_public_path ? `Public path: ${business.menu_pdf_public_path}` : 'PDF Document'}
                    </p>
                  </div>
                </div>

                <a
                  href={business.menu_pdf_drive_link || '#'}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-600 hover:text-teal-700 bg-white hover:bg-slate-100 border border-slate-200 px-3.5 py-2 rounded-xl transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open PDF</span>
                </a>
              </div>
            </Card>
          )}

          {/* Google Drive Automated Archival Card */}
          <Card className="p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <span>Google Drive Archival Status</span>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                    business.media_archival_status === 'completed'
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                      : business.media_archival_status === 'processing'
                      ? 'bg-blue-100 text-blue-800 border border-blue-200'
                      : business.media_archival_status === 'failed'
                      ? 'bg-rose-100 text-rose-800 border border-rose-200'
                      : business.media_archival_status === 'pending'
                      ? 'bg-amber-100 text-amber-800 border border-amber-200'
                      : 'bg-slate-100 text-slate-600 border border-slate-200'
                  }`}>
                    {business.media_archival_status || 'not_applicable'}
                  </span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Original media backup preserved in configured Google Drive hierarchy
                </p>
              </div>

              {business.status === 'published' && business.media_archival_status !== 'completed' && (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={handleRetryArchival}
                  isLoading={isRetryingArchival}
                  className="bg-teal-600 hover:bg-teal-700 text-white rounded-xl"
                >
                  <RefreshCw className="w-3.5 h-3.5 mr-1" />
                  Retry Archival
                </Button>
              )}
            </div>

            {archivalError && (
              <p className="text-xs text-rose-600 bg-rose-50 border border-rose-200 p-3 rounded-xl flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{archivalError}</span>
              </p>
            )}

            {business.media_archival_error && business.media_archival_status === 'failed' && (
              <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 p-3 rounded-xl space-y-1">
                <p className="font-bold">Archival Notice:</p>
                <p className="text-[11px] leading-relaxed">{business.media_archival_error}</p>
              </div>
            )}

            <div className="space-y-2 text-xs text-slate-600">
              {business.drive_folder_id && (
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                  <span className="font-medium text-slate-500">Drive Folder:</span>
                  <a
                    href={`https://drive.google.com/drive/folders/${business.drive_folder_id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-teal-600 hover:underline font-mono inline-flex items-center gap-1"
                  >
                    <span>{business.drive_folder_id}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}

              {business.cover_image_drive_file_id && (
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                  <span className="font-medium text-slate-500">Cover Image Drive File ID:</span>
                  <span className="font-mono text-slate-700">{business.cover_image_drive_file_id}</span>
                </div>
              )}

              {business.menu_pdf_drive_file_id && (
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                  <span className="font-medium text-slate-500">PDF Menu Drive File ID:</span>
                  <span className="font-mono text-slate-700">{business.menu_pdf_drive_file_id}</span>
                </div>
              )}

              {business.media_archived_at && (
                <div className="flex items-center justify-between py-1.5">
                  <span className="font-medium text-slate-500">Archived At:</span>
                  <span className="text-slate-700">{formatDateTime(business.media_archived_at)}</span>
                </div>
              )}

              {!business.drive_folder_id && business.media_archival_status !== 'failed' && (
                <p className="text-xs text-slate-400 italic py-2">
                  Original media is stored securely in Supabase Storage. Archival to Google Drive will execute automatically when Apps Script Web App is configured.
                </p>
              )}
            </div>
          </Card>
        </div>
      )}

      {/* TAB 4: ACTIVITY AUDIT TRAIL */}
      {activeTab === 'activity' && (
        <Card className="p-6 space-y-4 animate-fade-in max-w-3xl">
          <h3 className="text-sm font-bold text-slate-900">
            Audit History for {business.name}
          </h3>

          <div className="divide-y divide-slate-100">
            {activityLogs.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 italic">No activity entries recorded for this listing.</p>
            ) : (
              activityLogs.map((log) => (
                <div key={log.id} className="py-3 flex items-start justify-between gap-4 text-xs">
                  <div>
                    <div className="font-semibold text-slate-800">{log.description}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      By <span className="font-medium text-slate-600">{log.performed_by_name || 'Unknown Admin'}</span>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-400 whitespace-nowrap">
                    {formatDateTime(log.created_at)}
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      )}

      {/* Add Category Modal */}
      <Modal
        isOpen={isAddCatModalOpen}
        onClose={() => setIsAddCatModalOpen(false)}
        title="Add Menu Category"
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setIsAddCatModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" onClick={handleCreateCategory} disabled={!newCatName.trim()}>
              Create Category
            </Button>
          </div>
        }
      >
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Category Name
          </label>
          <input
            type="text"
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            placeholder="e.g. Desserts & Waffles"
            className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-800 focus:outline-none focus:border-teal-500"
          />
        </div>
      </Modal>

      {/* Add Item Modal */}
      <Modal
        isOpen={isAddItemModalOpen}
        onClose={() => setIsAddItemModalOpen(false)}
        title="Add Menu Item"
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setIsAddItemModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" onClick={handleCreateMenuItem} disabled={!itemForm.name.trim()}>
              Add to Menu
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Item Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={itemForm.name}
              onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })}
              placeholder="e.g. Caramel Macchiato"
              className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-800 focus:outline-none focus:border-teal-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Price (₹) <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                value={itemForm.price}
                onChange={(e) => setItemForm({ ...itemForm, price: parseFloat(e.target.value) || 0 })}
                className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-800 focus:outline-none focus:border-teal-500 font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Food Type
              </label>
              <select
                value={itemForm.food_type}
                onChange={(e) => setItemForm({ ...itemForm, food_type: e.target.value as FoodType })}
                className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-800 focus:outline-none focus:border-teal-500 font-medium"
              >
                <option value="veg">Veg</option>
                <option value="non-veg">Non-Veg</option>
                <option value="egg">Egg</option>
                <option value="vegan">Vegan</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Description
            </label>
            <input
              type="text"
              value={itemForm.description}
              onChange={(e) => setItemForm({ ...itemForm, description: e.target.value })}
              placeholder="e.g. Steamed milk with vanilla-flavored syrup, marked with espresso"
              className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-800 focus:outline-none focus:border-teal-500"
            />
          </div>
        </div>
      </Modal>

      {/* Replace Photo Modal */}
      <Modal
        isOpen={isReplacePhotoModalOpen}
        onClose={() => setIsReplacePhotoModalOpen(false)}
        title="Replace Cover Photo"
        subtitle="Provide a new Google Drive shareable link for this cafe."
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setIsReplacePhotoModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleReplacePhoto}
              isLoading={isPhotoValidating}
              disabled={!newPhotoUrl.trim()}
            >
              Verify & Update
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Google Drive Shareable Link
            </label>
            <input
              type="text"
              value={newPhotoUrl}
              onChange={(e) => {
                setNewPhotoUrl(e.target.value);
                setPhotoError(null);
              }}
              placeholder="https://drive.google.com/file/d/.../view?usp=sharing"
              className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-800 focus:outline-none focus:border-teal-500"
            />
            {photoError && (
              <p className="text-xs text-rose-500 mt-1 font-medium">{photoError}</p>
            )}
          </div>
        </div>
      </Modal>

      {/* Archive Confirm */}
      <ConfirmDialog
        isOpen={isArchiveConfirmOpen}
        onClose={() => setIsArchiveConfirmOpen(false)}
        onConfirm={async () => {
          await zipbiApi.archiveBusiness(business.id);
          setIsArchiveConfirmOpen(false);
          loadAllData();
        }}
        title="Archive Business"
        description={`Are you sure you want to archive ${business.name}?`}
        confirmText="Archive"
        variant="warning"
      />

      {/* Strong Irreversible Confirmation Dialog for Permanent Deletion */}
      <Modal
        isOpen={isDeleteModalOpen}
        onClose={() => {
          if (!isDeleting) {
            setIsDeleteModalOpen(false);
            setDeleteError(null);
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
              You are about to permanently delete <strong>"{business.name}"</strong> ({business.locality}).
            </p>
            <p className="text-slate-600 leading-relaxed">
              This will immediately and permanently erase:
            </p>
            <ul className="list-disc pl-4 space-y-1 text-slate-700 font-medium">
              <li>All business information, address, and coordinates</li>
              <li>All menu categories and submitted menu items ({categories.reduce((a, c) => a + (c.items?.length || 0), 0)} items)</li>
              <li>PDF menu card links and associated storage files</li>
              <li>Review feedback history and related notifications</li>
            </ul>
          </div>

          {deleteError && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
              <span className="font-medium">{deleteError}</span>
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-3">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setIsDeleteModalOpen(false);
                setDeleteError(null);
              }}
              disabled={isDeleting}
              className="rounded-xl"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={handleDeletePermanently}
              isLoading={isDeleting}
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
