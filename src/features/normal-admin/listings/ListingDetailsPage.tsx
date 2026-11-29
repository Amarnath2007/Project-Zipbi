import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { 
  ArrowLeft, 
  MapPin, 
  Phone, 
  Clock, 
  CheckCircle, 
  AlertTriangle, 
  ExternalLink, 
  Edit3, 
  UtensilsCrossed,
  Share2,
  Calendar,
  FileText,
  MessageSquare
} from 'lucide-react';
import { zipbiApi } from '@/lib/supabase/client';
import { Business, MenuCategory, BusinessFeedback } from '@/types';
import { Card } from '@/components/shared/Card';
import { Button } from '@/components/shared/Button';
import { Badge } from '@/components/shared/Badge';
import { Modal } from '@/components/shared/Modal';
import { LocationPickerMap } from '@/components/map/LocationPickerMap';
import { formatDate, formatDateTime, formatRelativeTime, formatPriceLevel, getDisplayTimings } from '@/lib/utils/formatters';

export const ListingDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [business, setBusiness] = useState<Business | null>(null);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [feedbacks, setFeedbacks] = useState<BusinessFeedback[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState<string>('');
  const [menuPdfPreviewUrl, setMenuPdfPreviewUrl] = useState<string>('');

  // Reverification Confirmation Modal State
  const [isConfirmReverificationOpen, setIsConfirmReverificationOpen] = useState(false);
  const [confirmationNotes, setConfirmationNotes] = useState('');
  const [isSubmittingConfirm, setIsSubmittingConfirm] = useState(false);

  const loadData = async () => {
    if (!id) return;
    try {
      setIsLoading(true);
      const [biz, cats, fbs] = await Promise.all([
        zipbiApi.getBusinessById(id),
        zipbiApi.getMenuCategories(id),
        zipbiApi.getBusinessFeedback(id),
      ]);
      if (!biz) {
        navigate('/admin/listings');
        return;
      }
      setBusiness(biz);
      setCategories(cats);
      setFeedbacks(fbs);

      if (biz.cover_image_storage_path && biz.status !== 'published') {
        try {
          const { mediaStorage } = await import('@/lib/services/mediaStorage');
          const signed = await mediaStorage.getSignedUrl('business-submissions', biz.cover_image_storage_path, 7200);
          setCoverPreviewUrl(signed);
        } catch (_) {
          setCoverPreviewUrl(biz.cover_photo_url);
        }
      } else {
        setCoverPreviewUrl(biz.cover_photo_url);
      }

      if (biz.menu_pdf_storage_path && biz.status !== 'published') {
        try {
          const { mediaStorage } = await import('@/lib/services/mediaStorage');
          const signed = await mediaStorage.getSignedUrl('menu-submissions', biz.menu_pdf_storage_path, 7200);
          setMenuPdfPreviewUrl(signed);
        } catch (_) {
          setMenuPdfPreviewUrl(biz.menu_pdf_drive_link || '');
        }
      } else {
        setMenuPdfPreviewUrl(biz.menu_pdf_drive_link || '');
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [id]);

  const handleConfirmReverification = async () => {
    if (!business) return;
    try {
      setIsSubmittingConfirm(true);
      await zipbiApi.confirmReverification(business.id, confirmationNotes.trim() || undefined);
      setIsConfirmReverificationOpen(false);
      setConfirmationNotes('');
      await loadData();
    } catch (e: any) {
      alert(e.message || 'Error confirming reverification');
    } finally {
      setIsSubmittingConfirm(false);
    }
  };

  if (isLoading || !business) {
    return (
      <div className="py-16 flex items-center justify-center">
        <div className="w-8 h-8 border-3 border-teal-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const isChangesRequested = business.status === 'draft' && Boolean(business.review_notes);
  const isUnderReview = business.status === 'submitted';
  const isPublished = business.status === 'published';

  return (
    <div className="space-y-4 max-w-2xl mx-auto pb-8">
      {/* Top Navigation */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => navigate('/admin/listings')}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 transition-colors p-1"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Listing Details</span>
        </button>
      </div>

      {/* Hero Cover Photo */}
      <div className="relative rounded-2xl overflow-hidden border border-slate-200/80 shadow-xs h-48 sm:h-64 bg-slate-100">
        <img
          src={coverPreviewUrl || business.cover_photo_url || 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=800'}
          alt={business.name}
          className="w-full h-full object-cover"
          onError={(e) => {
            (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=800';
          }}
        />
        <div className="absolute top-3 right-3">
          {business.reverification_required ? (
            <span className="bg-amber-600 text-white font-bold text-xs px-3 py-1 rounded-full shadow-md flex items-center gap-1.5 animate-pulse">
              <AlertTriangle className="w-3.5 h-3.5" />
              Reverification Required
            </span>
          ) : isChangesRequested ? (
            <span className="bg-orange-600 text-white font-bold text-xs px-3 py-1 rounded-full shadow-md">
              Changes Requested
            </span>
          ) : isUnderReview ? (
            <span className="bg-amber-600 text-white font-bold text-xs px-3 py-1 rounded-full shadow-md">
              Under Review
            </span>
          ) : isPublished ? (
            <span className="bg-emerald-600 text-white font-bold text-xs px-3 py-1 rounded-full shadow-md">
              Published
            </span>
          ) : (
            <span className="bg-slate-700 text-white font-bold text-xs px-3 py-1 rounded-full shadow-md">
              Draft
            </span>
          )}
        </div>
      </div>

      {/* Title & Category Header */}
      <div>
        <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
          {business.name}
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          {business.category} • {business.locality}
          {business.price_level && (
            <span className="font-semibold text-slate-700 ml-1.5 bg-slate-100 px-2 py-0.5 rounded text-[11px]">
              {formatPriceLevel(business.price_level)}
            </span>
          )}
        </p>
      </div>

      {/* ========================================================================= */}
      {/* 1. STATUS BANNERS                                                        */}
      {/* ========================================================================= */}

      {/* State 0: Reverification Required by Super Admin */}
      {business.reverification_required && (
        <Card className="p-4 sm:p-5 bg-gradient-to-br from-amber-500/15 to-amber-500/5 border-2 border-amber-400 space-y-3.5 shadow-xs">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center shrink-0 border border-amber-300">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-amber-950">
                Reverification Required by Super Admin
              </h3>
              <p className="text-xs text-amber-900 mt-0.5">
                The ZipBi team has reviewed or adjusted details for this business and requested your confirmation before publishing.
              </p>
            </div>
          </div>

          <div className="bg-white/95 rounded-xl p-3.5 border border-amber-200 shadow-2xs space-y-1">
            <span className="text-[10px] font-bold text-amber-900 uppercase tracking-wider block">
              Instructions & Notes from Super Admin:
            </span>
            <p className="text-xs text-slate-800 font-medium italic">
              "{business.reverification_reason || business.review_notes || 'Please confirm the updated listing details.'}"
            </p>
            {business.reverification_requested_at && (
              <span className="text-[11px] text-slate-400 block pt-1">
                Requested on {formatDateTime(business.reverification_requested_at)}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            <Button
              onClick={() => setIsConfirmReverificationOpen(true)}
              variant="primary"
              size="lg"
              icon={<CheckCircle className="w-4 h-4" />}
              className="justify-center bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 rounded-xl shadow-xs"
            >
              Confirm Accuracy & Resubmit
            </Button>
            <Button
              onClick={() => navigate(`/admin/businesses/new?edit=${business.id}`)}
              variant="secondary"
              size="lg"
              icon={<Edit3 className="w-4 h-4" />}
              className="justify-center font-bold py-2.5 rounded-xl border-slate-300"
            >
              Edit & Make Corrections
            </Button>
          </div>
        </Card>
      )}

      {/* State A: Changes Requested (Matches Mobile Mockup 8) */}
      {isChangesRequested && (
        <Card className="p-4 sm:p-5 bg-gradient-to-br from-amber-50/70 to-orange-50/60 border border-orange-200 space-y-3.5">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-full bg-orange-100 text-orange-700 flex items-center justify-center shrink-0 border border-orange-300">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-orange-950">
                Changes Requested
              </h3>
              <p className="text-xs text-orange-800/90 mt-0.5">
                The ZipBi team has requested some changes to this listing.
              </p>
            </div>
          </div>

          {/* Feedback from ZipBi Team box */}
          <div className="bg-white/90 rounded-xl p-3.5 border border-orange-200/80 shadow-2xs">
            <span className="text-[10px] font-bold text-orange-900 uppercase tracking-wider block mb-1">
              Feedback from ZipBi Team:
            </span>
            <p className="text-xs text-slate-800 font-medium italic">
              "{business.review_notes}"
            </p>
          </div>

          {/* Prominent Edit & Resubmit Action */}
          <Button
            onClick={() => navigate(`/admin/businesses/new?edit=${business.id}`)}
            variant="primary"
            size="lg"
            icon={<Edit3 className="w-4 h-4" />}
            className="w-full justify-center bg-[#0D9488] hover:bg-[#0f766e] text-white font-bold py-3 rounded-xl shadow-xs"
          >
            Edit & Resubmit
          </Button>
        </Card>
      )}

      {/* State B: Under Review */}
      {isUnderReview && (
        <Card className="p-4 sm:p-5 bg-amber-50/70 border border-amber-200 space-y-2">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 border border-amber-300">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-amber-950">
                Your business has been submitted successfully
              </h3>
              <p className="text-xs text-amber-800/90 mt-0.5">
                The ZipBi team is currently reviewing your listing. You will be notified as soon as it's published.
              </p>
              {business.submitted_at && (
                <span className="text-[11px] text-amber-700 font-medium mt-1.5 block">
                  Submitted on {formatDateTime(business.submitted_at)}
                </span>
              )}
            </div>
          </div>
        </Card>
      )}

      {/* State C: Published */}
      {isPublished && (
        <Card className="p-4 sm:p-5 bg-emerald-50/70 border border-emerald-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 border border-emerald-300">
              <CheckCircle className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-emerald-950">
                Congratulations! Live on ZipBi
              </h3>
              <p className="text-xs text-emerald-800/90 mt-0.5">
                Your business is publicly listed in the Coimbatore directory.
              </p>
            </div>
          </div>

          <Button
            onClick={() => navigate('/explore')}
            variant="primary"
            size="sm"
            icon={<ExternalLink className="w-3.5 h-3.5" />}
            className="bg-[#0D9488] text-white self-start sm:self-auto rounded-xl"
          >
            View Live Listing
          </Button>
        </Card>
      )}

      {/* ========================================================================= */}
      {/* 2. BUSINESS DETAILS OVERVIEW                                              */}
      {/* ========================================================================= */}
      <Card className="p-4 sm:p-5 space-y-3.5">
        <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
          Business Details
        </h3>

        {business.description && (
          <p className="text-xs text-slate-600 leading-relaxed">
            {business.description}
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-600 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
            <span>{business.address ? `${business.address}, ${business.locality}` : `${business.locality}, Coimbatore`}</span>
          </div>

          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-slate-400 shrink-0" />
            <span>Shop Timings: <strong className="text-slate-800 font-semibold">{getDisplayTimings(business)}</strong></span>
          </div>

          {business.phone && (
            <div className="flex items-center gap-2">
              <Phone className="w-4 h-4 text-slate-400 shrink-0" />
              <span>{business.phone}</span>
            </div>
          )}
        </div>

        {business.google_maps_url && (
          <div className="pt-1">
            <a
              href={business.google_maps_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs text-teal-600 hover:text-teal-700 font-semibold"
            >
              <span>Open in Google Maps</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        )}

        {/* Map Preview */}
        <div className="pt-2 rounded-xl overflow-hidden border border-slate-200">
          <LocationPickerMap
            latitude={business.latitude}
            longitude={business.longitude}
            interactive={false}
            height="180px"
          />
        </div>
      </Card>

      {/* PDF Menu Card (if attached) */}
      {(menuPdfPreviewUrl || business.menu_pdf_drive_link || business.menu_pdf_storage_path) && (
        <Card className="p-4 sm:p-5 space-y-3 bg-teal-50/20 border-teal-100">
          <div className="flex items-center justify-between pb-2 border-b border-teal-100">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-teal-600" />
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Official Menu Card (PDF)
              </h3>
            </div>
            <span className="text-[11px] font-semibold text-teal-700 bg-teal-100/60 px-2 py-0.5 rounded-full">
              PDF Document
            </span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3.5 rounded-xl border border-teal-200/80">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-teal-100 text-teal-700 flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4" />
              </div>
              <div className="text-xs">
                <span className="font-bold text-slate-800 block">Menu Card PDF Attached</span>
                <span className="text-[11px] text-slate-400 truncate max-w-xs block">
                  {business.menu_pdf_storage_path ? 'Stored securely in ZipBi Storage' : 'Google Drive PDF document'}
                </span>
              </div>
            </div>

            <a
              href={menuPdfPreviewUrl || business.menu_pdf_drive_link || '#'}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-teal-600 text-white hover:bg-teal-700 transition-colors shadow-2xs"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>View PDF Menu</span>
            </a>
          </div>
        </Card>
      )}

      {/* ========================================================================= */}
      {/* 3. MENU PREVIEW                                                          */}
      {/* ========================================================================= */}
      <Card className="p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <UtensilsCrossed className="w-4 h-4 text-teal-600" />
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Menu ({categories.reduce((acc, c) => acc + (c.items?.length || 0), 0)} items)
            </h3>
          </div>
        </div>

        {categories.length === 0 ? (
          <p className="text-xs text-slate-400 py-2">
            No menu items added for this business.
          </p>
        ) : (
          <div className="space-y-4">
            {categories.map((cat) => (
              <div key={cat.id} className="space-y-1.5">
                <h4 className="text-xs font-bold text-teal-900 bg-teal-50/60 px-2 py-1 rounded-lg">
                  {cat.name}
                </h4>
                <div className="divide-y divide-slate-100 text-xs">
                  {cat.items?.map((item) => (
                    <div key={item.id} className="py-2 flex items-center justify-between">
                      <div>
                        <span className="font-semibold text-slate-800">{item.name}</span>
                        {item.description && (
                          <p className="text-[11px] text-slate-400">{item.description}</p>
                        )}
                      </div>
                      <span className="font-bold text-slate-900">₹{item.price}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* ========================================================================= */}
      {/* 4. FEEDBACK & REVIEW HISTORY FROM SUPER ADMIN                             */}
      {/* ========================================================================= */}
      {feedbacks.length > 0 && (
        <Card className="p-4 sm:p-5 space-y-3 bg-white border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-teal-600" />
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Review Feedback & History ({feedbacks.length})
              </h3>
            </div>
          </div>

          <div className="space-y-2.5">
            {feedbacks.map((fb) => {
              const isReverification = fb.feedback_type === 'REVERIFICATION_REQUEST';
              const isChanges = fb.feedback_type === 'CHANGES_REQUESTED';
              const isConfirmation = fb.feedback_type === 'REVERIFICATION_CONFIRMATION';

              return (
                <div
                  key={fb.id}
                  className={`p-3 rounded-xl border text-xs space-y-1 ${
                    isReverification
                      ? 'bg-amber-50/70 border-amber-200 text-amber-950'
                      : isChanges
                      ? 'bg-orange-50/70 border-orange-200 text-orange-950'
                      : isConfirmation
                      ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                      : 'bg-slate-50 border-slate-200/80 text-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <div className="flex items-center gap-2">
                      <span className="font-bold">{fb.author_name}</span>
                      <span className={`px-1.5 py-0.2 rounded font-semibold text-[10px] uppercase ${
                        isReverification
                          ? 'bg-amber-200/80 text-amber-900'
                          : isChanges
                          ? 'bg-orange-200/80 text-orange-900'
                          : isConfirmation
                          ? 'bg-emerald-200/80 text-emerald-900'
                          : 'bg-slate-200 text-slate-700'
                      }`}>
                        {fb.feedback_type.replace('_', ' ')}
                      </span>
                    </div>
                    <span className="text-slate-400 font-mono text-[10px]">
                      {formatDateTime(fb.created_at)}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed whitespace-pre-wrap">
                    {fb.message}
                  </p>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Reverification Confirmation Modal */}
      <Modal
        isOpen={isConfirmReverificationOpen}
        onClose={() => setIsConfirmReverificationOpen(false)}
        title="Confirm Listing Accuracy"
        subtitle={`Confirm that details for "${business.name}" are accurate and return this listing for final Super Admin review.`}
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setIsConfirmReverificationOpen(false)}
              disabled={isSubmittingConfirm}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={handleConfirmReverification}
              isLoading={isSubmittingConfirm}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
            >
              Confirm & Return to Review
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="bg-amber-50 p-3 rounded-xl border border-amber-200 text-xs text-amber-900 leading-relaxed">
            <strong>Super Admin Request:</strong>
            <p className="mt-1 font-medium italic">
              "{business.reverification_reason || business.review_notes || 'Please confirm the updated listing details.'}"
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Confirmation Notes (Optional message to Super Admin)
            </label>
            <textarea
              value={confirmationNotes}
              onChange={(e) => setConfirmationNotes(e.target.value)}
              rows={3}
              placeholder="e.g. Verified with café owner. Opening hours and phone number are accurate..."
              className="w-full text-xs bg-white border border-slate-200 rounded-xl p-3 text-slate-900 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <p className="text-[11px] text-slate-500">
            Clicking confirm will clear the reverification flag, record your confirmation in the review history, and return the listing to the Super Admin review queue for final publication.
          </p>
        </div>
      </Modal>
    </div>
  );
};
