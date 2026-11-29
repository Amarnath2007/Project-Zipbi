import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { 
  ArrowLeft, 
  CheckCircle, 
  RotateCcw, 
  Archive, 
  MapPin, 
  Phone, 
  Clock, 
  ExternalLink,
  UtensilsCrossed,
  FileText,
  Edit3,
  MessageSquare,
  AlertTriangle,
  Send
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { zipbiApi } from '@/lib/supabase/client';
import { Business, MenuCategory, BusinessFeedback } from '@/types';
import { Card } from '@/components/shared/Card';
import { Button } from '@/components/shared/Button';
import { Badge } from '@/components/shared/Badge';
import { Modal } from '@/components/shared/Modal';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { LocationPickerMap } from '@/components/map/LocationPickerMap';
import { formatDateTime, formatPriceLevel, getDisplayTimings } from '@/lib/utils/formatters';

export const ReviewDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [business, setBusiness] = useState<Business | null>(null);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [feedbacks, setFeedbacks] = useState<BusinessFeedback[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Media Inspection State
  const [coverPreviewUrl, setCoverPreviewUrl] = useState<string>('');
  const [menuPdfPreviewUrl, setMenuPdfPreviewUrl] = useState<string>('');
  const [publishError, setPublishError] = useState<string | null>(null);
  const [isPublishingMedia, setIsPublishingMedia] = useState(false);

  // Action Modals State
  const [isRequestChangesOpen, setIsRequestChangesOpen] = useState(false);
  const [reviewNotes, setReviewNotes] = useState('');
  const [reviewNotesError, setReviewNotesError] = useState<string | null>(null);

  // Reverification Modal State
  const [isReverificationModalOpen, setIsReverificationModalOpen] = useState(false);
  const [reverificationReason, setReverificationReason] = useState('');
  const [reverificationError, setReverificationError] = useState<string | null>(null);

  // Send Feedback Modal State
  const [isFeedbackModalOpen, setIsFeedbackModalOpen] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const [isApproveOpen, setIsApproveOpen] = useState(false);
  const [isArchiveOpen, setIsArchiveOpen] = useState(false);
  const [isSubmittingAction, setIsSubmittingAction] = useState(false);

  const loadData = useCallback(async () => {
    if (!id) return;
    try {
      const [biz, cats, fbs] = await Promise.all([
        zipbiApi.getBusinessById(id),
        zipbiApi.getMenuCategories(id),
        zipbiApi.getBusinessFeedback(id),
      ]);

      if (!biz) {
        navigate('/super-admin/reviews');
        return;
      }
      setBusiness(biz);
      setCategories(cats);
      setFeedbacks(fbs);

      // Resolve signed preview URLs for private media if stored in Supabase Storage
      if (biz.cover_image_storage_path) {
        try {
          const { mediaStorage } = await import('@/lib/services/mediaStorage');
          const signed = await mediaStorage.getSignedUrl('business-submissions', biz.cover_image_storage_path, 7200);
          setCoverPreviewUrl(signed);
        } catch {
          setCoverPreviewUrl(biz.cover_photo_url);
        }
      } else {
        setCoverPreviewUrl(biz.cover_photo_url);
      }

      if (biz.menu_pdf_storage_path) {
        try {
          const { mediaStorage } = await import('@/lib/services/mediaStorage');
          const signed = await mediaStorage.getSignedUrl('menu-submissions', biz.menu_pdf_storage_path, 7200);
          setMenuPdfPreviewUrl(signed);
        } catch {
          setMenuPdfPreviewUrl(biz.menu_pdf_drive_link || '');
        }
      } else {
        setMenuPdfPreviewUrl(biz.menu_pdf_drive_link || '');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  }, [id, navigate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Action: Send Feedback to Normal Admin
  const handleSendFeedback = async () => {
    if (!feedbackMessage.trim()) {
      setFeedbackError('Please enter a feedback message.');
      return;
    }
    if (!business) return;

    try {
      setIsSubmittingAction(true);
      await zipbiApi.sendBusinessFeedback(business.id, feedbackMessage.trim());
      setIsFeedbackModalOpen(false);
      setFeedbackMessage('');
      setFeedbackError(null);
      await loadData();
    } catch (err) {
      console.error(err);
    } finally {
      setIsSubmittingAction(false);
    }
  };

  // Action: Require Reverification
  const handleRequireReverification = async () => {
    if (!reverificationReason.trim()) {
      setReverificationError('Please provide a reason or instructions detailing what needs to be reverified.');
      return;
    }
    if (!business) return;

    try {
      setIsSubmittingAction(true);
      await zipbiApi.requireReverification(business.id, reverificationReason.trim());
      setIsReverificationModalOpen(false);
      setReverificationReason('');
      setReverificationError(null);
      await loadData();
    } catch (err) {
      console.error(err);
    } finally {
      setIsSubmittingAction(false);
    }
  };

  // Action 1: Request Changes
  const handleRequestChanges = async () => {
    if (!reviewNotes.trim()) {
      setReviewNotesError('Please enter constructive feedback detailing what needs to be changed.');
      return;
    }
    if (!business) return;

    try {
      setIsSubmittingAction(true);
      await zipbiApi.requestChanges(business.id, reviewNotes.trim());
      setIsRequestChangesOpen(false);
      navigate('/super-admin/reviews');
    } catch (err) {
      console.error(err);
    } finally {
      setIsSubmittingAction(false);
    }
  };

  // Action 2: Approve & Publish
  const handleApprove = async () => {
    if (!business) return;
    try {
      setIsSubmittingAction(true);
      setIsPublishingMedia(true);
      setPublishError(null);

      await zipbiApi.approveAndPublishBusiness(business.id);

      // Celebrate with confetti!
      try {
        confetti({
          particleCount: 80,
          spread: 60,
          origin: { y: 0.6 },
          colors: ['#0d9488', '#10b981', '#14b8a6'],
        });
      } catch {
        // Confetti animation is purely decorative
      }

      setIsApproveOpen(false);
      navigate(`/super-admin/businesses/${business.id}`);
    } catch (err: any) {
      console.error('[handleApprove] Error:', err);
      setPublishError(err.message || 'Failed to approve and publish business.');
    } finally {
      setIsSubmittingAction(false);
      setIsPublishingMedia(false);
    }
  };

  // Action 3: Archive
  const handleArchive = async () => {
    if (!business) return;
    try {
      setIsSubmittingAction(true);
      await zipbiApi.archiveBusiness(business.id);
      setIsArchiveOpen(false);
      navigate('/super-admin/businesses');
    } catch (err) {
      console.error(err);
    } finally {
      setIsSubmittingAction(false);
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
      {/* Top back navigation and Status bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <Link
          to="/super-admin/reviews"
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Review Queue</span>
        </Link>

        {/* Action Bar */}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => navigate(`/super-admin/reviews/${business.id}/edit`)}
            icon={<Edit3 className="w-3.5 h-3.5 text-teal-600" />}
            className="text-teal-700 bg-teal-50/60 hover:bg-teal-100/60 border-teal-200"
          >
            Edit Details
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => setIsFeedbackModalOpen(true)}
            icon={<MessageSquare className="w-3.5 h-3.5 text-slate-600" />}
            className="text-slate-700 hover:bg-slate-50 border-slate-200"
          >
            Send Feedback
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setReverificationReason(business.reverification_reason || business.review_notes || '');
              setIsReverificationModalOpen(true);
            }}
            icon={<AlertTriangle className="w-3.5 h-3.5 text-amber-600" />}
            className={`border font-semibold ${
              business.reverification_required
                ? 'bg-amber-100 text-amber-900 border-amber-400'
                : 'text-amber-800 bg-amber-50 hover:bg-amber-100 border-amber-300'
            }`}
          >
            {business.reverification_required ? 'Reverification Pending' : 'Require Reverification'}
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setReviewNotes(business.review_notes || '');
              setIsRequestChangesOpen(true);
            }}
            icon={<RotateCcw className="w-3.5 h-3.5 text-amber-600" />}
            className="text-amber-700 bg-amber-50/60 hover:bg-amber-100/60 border-amber-200"
          >
            Request Changes
          </Button>

          <Button
            variant="primary"
            size="sm"
            onClick={() => setIsApproveOpen(true)}
            icon={<CheckCircle className="w-4 h-4" />}
            className="bg-emerald-600 hover:bg-emerald-700 border-emerald-700 shadow-md font-semibold"
          >
            Approve & Publish
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => setIsArchiveOpen(true)}
            icon={<Archive className="w-3.5 h-3.5 text-rose-500" />}
            className="text-rose-600 hover:bg-rose-50 border-slate-200"
          >
            Archive
          </Button>
        </div>
      </div>

      {/* 2-Column Review Interface */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT COLUMN: Business Details, Hours, Menu, Submission info (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          {/* Reverification Required Alert Banner */}
          {business.reverification_required && (
            <div className="bg-amber-500/10 border-2 border-amber-400 rounded-2xl p-4 flex items-start gap-3 shadow-xs animate-fade-in">
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-950 leading-relaxed">
                <span className="font-bold text-sm block mb-0.5 text-amber-900">
                  Reverification Required
                </span>
                <p className="font-medium text-amber-900 mb-1">
                  {business.reverification_reason || 'Super Admin has requested the submitting admin to confirm or correct details before publishing.'}
                </p>
                <div className="text-[11px] text-amber-700 flex items-center gap-2">
                  <span>Requested: {business.reverification_requested_at ? formatDateTime(business.reverification_requested_at) : 'Recently'}</span>
                  {business.last_edited_at && (
                    <span>• Last edited by Super Admin: {formatDateTime(business.last_edited_at)}</span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Submission Alert */}
          <div className="bg-amber-50/70 border border-amber-200/90 rounded-2xl p-4 flex items-start gap-3">
            <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-900 leading-relaxed">
              <span className="font-bold">Pending Super Admin Approval.</span> Submitted by{' '}
              <strong className="underline decoration-amber-400">{business.created_by_name || 'Admin'}</strong> on{' '}
              {business.submitted_at ? formatDateTime(business.submitted_at) : 'Recently'}.
              Verify menu completeness and map accuracy before publishing.
            </div>
          </div>

          {/* Overview Info Card */}
          <Card className="p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-xl font-bold text-slate-900">{business.name}</h2>
                  {business.reverification_required ? (
                    <Badge variant="reverification_required" />
                  ) : (
                    <Badge variant={business.status} />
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

            {business.description && (
              <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-3.5 rounded-xl border border-slate-100">
                {business.description}
              </p>
            )}

            {/* Address & Contact */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100 text-xs">
              <div>
                <span className="text-slate-400 font-semibold block mb-1">Physical Address:</span>
                <div className="flex items-start gap-2 text-slate-700">
                  <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  <span>{business.address || <em className="text-slate-400 font-normal">Not provided (Locality + Map Link only)</em>}</span>
                </div>
              </div>

              <div>
                <span className="text-slate-400 font-semibold block mb-1">Contact Phone:</span>
                <div className="flex items-center gap-2 text-slate-700">
                  <Phone className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>{business.phone || 'Not provided'}</span>
                </div>
              </div>
            </div>
          </Card>

          {/* Shop Timings & Operating Hours Card */}
          <Card className="p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-teal-600" />
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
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

          {/* PDF Menu Card Review (if attached) */}
          {(menuPdfPreviewUrl || business.menu_pdf_drive_link || business.menu_pdf_storage_path) && (
            <Card className="p-6 space-y-4 border-teal-100 bg-teal-50/20">
              <div className="flex items-center justify-between pb-3 border-b border-teal-100">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-teal-600" />
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                    {business.menu_pdf_storage_path ? 'Supabase PDF Menu Card' : 'Menu Card PDF'}
                  </h3>
                </div>
                <Badge variant="published" size="sm" />
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-teal-200/80 shadow-xs">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-teal-100 text-teal-700 flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-slate-800 block">Uploaded PDF Menu Card</span>
                    <span className="text-[11px] text-slate-500 font-mono truncate max-w-xs block">
                      {business.menu_pdf_storage_path 
                        ? `Path: ${business.menu_pdf_storage_path}` 
                        : (business.menu_pdf_drive_id ? `Drive ID: ${business.menu_pdf_drive_id}` : 'External PDF Document')}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <a
                    href={menuPdfPreviewUrl || business.menu_pdf_drive_link || '#'}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-teal-600 text-white hover:bg-teal-700 transition-colors shadow-xs"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open & Preview PDF</span>
                  </a>
                  <a
                    href={menuPdfPreviewUrl || business.menu_pdf_drive_link || '#'}
                    download={`${business.name.replace(/\s+/g, '_')}_menu.pdf`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors"
                  >
                    <span>Download</span>
                  </a>
                </div>
              </div>
            </Card>
          )}

          {/* Menu Catalog Review */}
          <Card className="p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <UtensilsCrossed className="w-4 h-4 text-teal-600" />
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                  Submitted Menu Catalog ({categories.reduce((acc, c) => acc + (c.items?.length || 0), 0)} Items)
                </h3>
              </div>
            </div>

            {categories.length === 0 ? (
              <p className="text-xs text-slate-400 italic">No menu categories or items have been added to this submission.</p>
            ) : (
              <div className="space-y-4">
                {categories.map((cat) => (
                  <div key={cat.id} className="border border-slate-200/90 rounded-xl overflow-hidden bg-white">
                    <div className="bg-slate-50 px-4 py-2 border-b border-slate-200 text-xs font-bold text-slate-800">
                      {cat.name} ({cat.items?.length || 0})
                    </div>
                    <div className="divide-y divide-slate-100">
                      {cat.items?.map((item) => (
                        <div key={item.id} className="p-3 px-4 flex items-center justify-between text-xs">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-slate-800">{item.name}</span>
                              <Badge variant={item.food_type} size="sm" />
                            </div>
                            {item.description && (
                              <p className="text-[11px] text-slate-400 mt-0.5">{item.description}</p>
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

          {/* Feedback & Review History Card */}
          <Card className="p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-teal-600" />
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                  Feedback & Review History ({feedbacks.length})
                </h3>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setIsFeedbackModalOpen(true)}
                icon={<MessageSquare className="w-3.5 h-3.5" />}
              >
                New Feedback
              </Button>
            </div>

            {/* Quick send feedback box */}
            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/80 space-y-2">
              <label className="block text-xs font-semibold text-slate-700">
                Direct Feedback to {business.created_by_name || 'Submitting Admin'}
              </label>
              <div className="flex items-start gap-2">
                <textarea
                  value={feedbackMessage}
                  onChange={(e) => {
                    setFeedbackMessage(e.target.value);
                    setFeedbackError(null);
                  }}
                  rows={2}
                  placeholder="e.g. Updated locality based on Google Maps location. Please verify the opening hours and contact details..."
                  className="w-full text-xs bg-white border border-slate-200 rounded-lg p-2.5 text-slate-900 focus:outline-none focus:border-teal-500 shadow-2xs"
                />
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={handleSendFeedback}
                  isLoading={isSubmittingAction}
                  icon={<Send className="w-3.5 h-3.5" />}
                  className="shrink-0 mt-0.5 bg-teal-700 hover:bg-teal-800"
                >
                  Send
                </Button>
              </div>
              {feedbackError && (
                <p className="text-xs text-rose-500 font-medium">{feedbackError}</p>
              )}
            </div>

            {/* Feedback History Timeline */}
            {feedbacks.length === 0 ? (
              <p className="text-xs text-slate-400 italic">No previous review feedback recorded for this listing.</p>
            ) : (
              <div className="space-y-3 pt-1">
                {feedbacks.map((fb) => {
                  const isReverification = fb.feedback_type === 'REVERIFICATION_REQUEST';
                  const isChanges = fb.feedback_type === 'CHANGES_REQUESTED';
                  const isConfirmation = fb.feedback_type === 'REVERIFICATION_CONFIRMATION';

                  return (
                    <div
                      key={fb.id}
                      className={`p-3.5 rounded-xl border text-xs space-y-1.5 transition-all ${
                        isReverification
                          ? 'bg-amber-50/70 border-amber-200 text-amber-950'
                          : isChanges
                          ? 'bg-orange-50/70 border-orange-200 text-orange-950'
                          : isConfirmation
                          ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                          : 'bg-white border-slate-200/90 text-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900">{fb.author_name}</span>
                          <span className={`px-1.5 py-0.2 rounded font-semibold uppercase text-[10px] ${
                            isReverification
                              ? 'bg-amber-200/80 text-amber-900'
                              : isChanges
                              ? 'bg-orange-200/80 text-orange-900'
                              : isConfirmation
                              ? 'bg-emerald-200/80 text-emerald-900'
                              : 'bg-slate-200/80 text-slate-700'
                          }`}>
                            {fb.feedback_type.replace('_', ' ')}
                          </span>
                        </div>
                        <span className="text-slate-400 font-mono">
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
            )}
          </Card>
        </div>

        {/* RIGHT COLUMN: Cover Photo & Map Preview (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          {/* Cover Photo Review */}
          <Card className="p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wide block">
                Cover Photo Review
              </span>
              <span className="text-[11px] font-semibold text-teal-800 bg-teal-50 px-2 py-0.5 rounded-full border border-teal-200">
                {business.cover_image_storage_path ? 'Supabase Storage' : 'External Asset'}
              </span>
            </div>

            <div className="rounded-xl overflow-hidden border border-slate-200/90 shadow-xs relative bg-slate-100 aspect-video">
              <img
                src={coverPreviewUrl || business.cover_photo_url}
                alt={business.name}
                className="w-full h-full object-cover"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=800';
                }}
              />
              <div className="absolute top-2.5 left-2.5 bg-white/95 backdrop-blur-xs text-emerald-800 text-[11px] font-semibold px-2.5 py-1 rounded-full border border-emerald-200 flex items-center gap-1 shadow-2xs">
                <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                <span>Original Submission Verified</span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1 text-xs">
              <button
                type="button"
                onClick={() => window.open(coverPreviewUrl || business.cover_photo_url, '_blank')}
                className="inline-flex items-center gap-1 text-teal-600 hover:text-teal-700 font-bold hover:underline"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>View Full Size</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setReviewNotes('Please upload a replacement cover photo with a clearer view of the storefront or dining area.');
                  setIsRequestChangesOpen(true);
                }}
                className="inline-flex items-center gap-1 text-rose-600 hover:text-rose-700 font-bold hover:underline"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Request Image Replacement</span>
              </button>
            </div>

            <div className="text-[11px] text-slate-400 font-mono truncate border-t border-slate-100 pt-2">
              {business.cover_image_storage_path 
                ? `Path: ${business.cover_image_storage_path}` 
                : `URL: ${business.cover_photo_url}`}
            </div>
          </Card>

          {/* Map Verification Preview */}
          <Card className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wide block">
                OpenStreetMap Geolocation
              </span>
              <span className="text-[11px] text-slate-400 font-mono">
                {business.latitude.toFixed(4)}, {business.longitude.toFixed(4)}
              </span>
            </div>

            <LocationPickerMap
              latitude={business.latitude}
              longitude={business.longitude}
              interactive={false}
              height="260px"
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

      {/* Action Modal 0A: Send Feedback */}
      <Modal
        isOpen={isFeedbackModalOpen}
        onClose={() => setIsFeedbackModalOpen(false)}
        title="Send Review Feedback"
        subtitle={`Send a review note to ${business.created_by_name || 'the submitting admin'} without changing listing status.`}
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setIsFeedbackModalOpen(false)}
              disabled={isSubmittingAction}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={handleSendFeedback}
              isLoading={isSubmittingAction}
              className="bg-teal-700 hover:bg-teal-800"
            >
              Send Feedback
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Feedback Message <span className="text-rose-500">*</span>
            </label>
            <textarea
              value={feedbackMessage}
              onChange={(e) => {
                setFeedbackMessage(e.target.value);
                setFeedbackError(null);
              }}
              rows={4}
              placeholder="e.g. Updated locality to Peelamedu based on Google Maps link. Please verify if the business offers indoor dining..."
              className="w-full text-xs bg-white border border-slate-200 rounded-xl p-3 text-slate-900 focus:outline-none focus:border-teal-500"
            />
            {feedbackError && (
              <p className="text-xs text-rose-500 mt-1 font-medium">{feedbackError}</p>
            )}
          </div>
          <p className="text-[11px] text-slate-500">
            This message will be appended to the permanent review feedback history and notify the submitting admin. The listing status remains unchanged.
          </p>
        </div>
      </Modal>

      {/* Action Modal 0B: Require Reverification */}
      <Modal
        isOpen={isReverificationModalOpen}
        onClose={() => setIsReverificationModalOpen(false)}
        title="Require Reverification"
        subtitle={`Flag "${business.name}" as requiring confirmation or corrections from ${business.created_by_name || 'the submitting admin'}.`}
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setIsReverificationModalOpen(false)}
              disabled={isSubmittingAction}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={handleRequireReverification}
              isLoading={isSubmittingAction}
              className="bg-amber-600 hover:bg-amber-700 border-amber-700"
            >
              Require Reverification
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Reverification Reason & Instructions <span className="text-rose-500">*</span>
            </label>
            <textarea
              value={reverificationReason}
              onChange={(e) => {
                setReverificationReason(e.target.value);
                setReverificationError(null);
              }}
              rows={4}
              placeholder="e.g. Updated the locality based on Google Maps location. Please verify the opening hours, contact details, and confirm accuracy before publication..."
              className="w-full text-xs bg-white border border-slate-200 rounded-xl p-3 text-slate-900 focus:outline-none focus:border-amber-500"
            />
            {reverificationError && (
              <p className="text-xs text-rose-500 mt-1 font-medium">{reverificationError}</p>
            )}
          </div>
          <div className="bg-amber-50 p-3 rounded-xl border border-amber-200 text-[11px] text-amber-900 leading-relaxed">
            <strong>Workflow:</strong> The listing will remain unpublished. The submitting Normal Admin will see a prominent <em>Reverification Required</em> notification and banner with your instructions, allowing them to confirm the details or make corrections.
          </div>
        </div>
      </Modal>

      {/* Action Modal 1: Request Changes */}
      <Modal
        isOpen={isRequestChangesOpen}
        onClose={() => setIsRequestChangesOpen(false)}
        title="Request Changes on Business Listing"
        subtitle={`Return "${business.name}" to Draft status and send feedback to ${business.created_by_name || 'the submitting admin'}.`}
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setIsRequestChangesOpen(false)}
              disabled={isSubmittingAction}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={handleRequestChanges}
              isLoading={isSubmittingAction}
              className="bg-amber-600 hover:bg-amber-700 border-amber-700"
            >
              Submit Feedback & Reopen
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Review Feedback / Required Changes <span className="text-rose-500">*</span>
            </label>
            <textarea
              value={reviewNotes}
              onChange={(e) => {
                setReviewNotes(e.target.value);
                setReviewNotesError(null);
              }}
              rows={4}
              placeholder="e.g. Please replace cover photo with high-resolution storefront photo, and verify Thursday closing hour..."
              className="w-full text-xs bg-white border border-slate-200 rounded-xl p-3 text-slate-900 focus:outline-none focus:border-amber-500"
            />
            {reviewNotesError && (
              <p className="text-xs text-rose-500 mt-1 font-medium">{reviewNotesError}</p>
            )}
          </div>
          <p className="text-[11px] text-slate-500">
            This will return the listing to <strong>Draft</strong> and record an activity log entry. The admin who submitted this listing will be able to edit and resubmit.
          </p>
        </div>
      </Modal>

      {/* Action Modal 2: Approve & Publish Confirmation */}
      <ConfirmDialog
        isOpen={isApproveOpen}
        onClose={() => {
          setIsApproveOpen(false);
          setPublishError(null);
        }}
        onConfirm={handleApprove}
        title="Approve & Publish Listing"
        description={
          publishError
            ? `Publication Error: ${publishError}. Please retry or check media file.`
            : `Are you sure you want to approve "${business.name}"? This will generate optimized WebP image variants (320px, 640px, 1200px), publish public media, make the listing live in the public directory, and initiate Google Drive archival.`
        }
        confirmText={isPublishingMedia ? 'Optimizing Media & Publishing...' : 'Approve & Publish Now'}
        variant={publishError ? 'danger' : 'success'}
        isLoading={isSubmittingAction}
      />

      {/* Action Modal 3: Archive Confirmation */}
      <ConfirmDialog
        isOpen={isArchiveOpen}
        onClose={() => setIsArchiveOpen(false)}
        onConfirm={handleArchive}
        title="Archive Listing"
        description={`Archive "${business.name}"? This listing will not appear in public searches.`}
        confirmText="Archive"
        variant="danger"
        isLoading={isSubmittingAction}
      />
    </div>
  );
};
