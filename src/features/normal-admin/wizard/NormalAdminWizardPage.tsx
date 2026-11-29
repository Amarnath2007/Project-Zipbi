import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { 
  ArrowLeft, 
  Check, 
  CheckCircle, 
  AlertCircle, 
  UtensilsCrossed, 
  Send, 
  FileText, 
  X, 
  Plus, 
  Trash2,
  FileCheck,
  RefreshCw,
  Info
} from 'lucide-react';
import { useAuth } from '@/features/auth/AuthContext';
import { zipbiApi } from '@/lib/supabase/client';
import { Business, PriceLevel, FoodType } from '@/types';
import { Card } from '@/components/shared/Card';
import { Button } from '@/components/shared/Button';
import { LocationPickerMap } from '@/components/map/LocationPickerMap';
import { isValidGoogleMapsUrl, parseGoogleMapsLink } from '@/lib/utils/maps';
import { parseMenuText, ParsedCategory } from '@/lib/utils/menuParser';
import { CoverPhotoUpload } from '@/components/shared/CoverPhotoUpload';
import { PdfMenuUpload } from '@/components/shared/PdfMenuUpload';
import { mediaStorage } from '@/lib/services/mediaStorage';
import { PRICE_LEVEL_OPTIONS, formatPriceLevel, getDisplayTimings } from '@/lib/utils/formatters';
import { SearchableLocalityCombobox } from '@/components/shared/SearchableLocalityCombobox';
import { ShopTimingsInput } from '@/components/shared/ShopTimingsInput';
import { BUSINESS_CATEGORIES } from '@/constants';
import confetti from 'canvas-confetti';

const CATEGORIES = BUSINESS_CATEGORIES;

export const NormalAdminWizardPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const editBusinessId = searchParams.get('edit');

  const [step, setStep] = useState<number>(1);
  const [businessId, setBusinessId] = useState<string>(() => editBusinessId || crypto.randomUUID());
  const [isPersistedInDb, setIsPersistedInDb] = useState<boolean>(Boolean(editBusinessId));

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    category: 'Cafe',
    description: '',
    phone: '',
    price_level: null as PriceLevel | null,
    shop_timings: '9:00 AM – 10:00 PM',
    address: '',
    locality: 'RS Puram',
    google_maps_url: '',
    latitude: 11.0168,
    longitude: 76.9558,
    cover_photo_url: '',
    cover_photo_drive_id: '',
    cover_image_storage_path: '',
    cover_photo_preview_url: '',
    menu_pdf_drive_link: '',
    menu_pdf_drive_id: '',
    menu_pdf_storage_path: '',
    menu_pdf_preview_url: '',
  });

  // Validation errors
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Maps Link validation & extraction state
  const [mapsExtracted, setMapsExtracted] = useState<boolean>(false);
  const [isPinAdjusted, setIsPinAdjusted] = useState<boolean>(false);

  // Cover photo accessibility state
  const [, setPhotoAccessible] = useState<boolean | null>(true);

  // Menu PDF accessibility state
  const [, setPdfAccessible] = useState<boolean | null>(null);

  // Structured Menu State
  const [menuChoice, setMenuChoice] = useState<'none' | 'manual' | 'paste'>('none');
  const [categories, setCategories] = useState<{ name: string; items: any[] }[]>([]);
  const [pasteMenuText, setPasteMenuText] = useState('');
  const [parsedPreview, setParsedPreview] = useState<ParsedCategory[] | null>(null);
  const [isAddCatOpen, setIsAddCatOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [selectedCatIdx, setSelectedCatIdx] = useState<number>(0);
  const [isAddItemOpen, setIsAddItemOpen] = useState(false);
  const [itemForm, setItemForm] = useState({
    name: '',
    price: 0,
    food_type: 'veg' as FoodType,
    description: '',
  });

  // Saving & submission states
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmittedSuccess, setIsSubmittedSuccess] = useState(false);
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const [lastSavedTime, setLastSavedTime] = useState<string | null>(null);

  // Load existing business if editing
  useEffect(() => {
    if (editBusinessId) {
      zipbiApi.getBusinessById(editBusinessId).then(async (biz) => {
        if (biz) {
          let coverPreview = biz.cover_photo_url || '';
          let menuPreview = biz.menu_pdf_drive_link || '';

          if (biz.cover_image_storage_path) {
            try {
              coverPreview = await mediaStorage.getSignedUrl('business-submissions', biz.cover_image_storage_path, 7200);
            } catch {
              // Graceful fallback to existing cover_photo_url
            }
          }

          if (biz.menu_pdf_storage_path) {
            try {
              menuPreview = await mediaStorage.getSignedUrl('menu-submissions', biz.menu_pdf_storage_path, 7200);
            } catch {
              // Graceful fallback to existing menu_pdf_drive_link
            }
          }

          setFormData({
            name: biz.name,
            category: biz.category,
            description: biz.description || '',
            phone: biz.phone || '',
            price_level: biz.price_level || null,
            shop_timings: biz.shop_timings || getDisplayTimings(biz) || '9:00 AM – 10:00 PM',
            address: biz.address || '',
            locality: biz.locality || 'RS Puram',
            google_maps_url: biz.google_maps_url || '',
            latitude: biz.latitude || 11.0168,
            longitude: biz.longitude || 76.9558,
            cover_photo_url: biz.cover_photo_url || coverPreview,
            cover_photo_drive_id: biz.cover_photo_drive_id || '',
            cover_image_storage_path: biz.cover_image_storage_path || '',
            cover_photo_preview_url: coverPreview,
            menu_pdf_drive_link: biz.menu_pdf_drive_link || menuPreview,
            menu_pdf_drive_id: biz.menu_pdf_drive_id || '',
            menu_pdf_storage_path: biz.menu_pdf_storage_path || '',
            menu_pdf_preview_url: menuPreview,
          });
          setPhotoAccessible(true);
          if (biz.menu_pdf_drive_link || biz.menu_pdf_storage_path) {
            setPdfAccessible(true);
          }
          if (biz.google_maps_url) {
            setMapsExtracted(true);
          }
        }
      });

      zipbiApi.getMenuCategories(editBusinessId).then((cats) => {
        if (cats && cats.length > 0) {
          setCategories(cats.map(c => ({
            name: c.name,
            items: (c.items || []).map(i => ({
              name: i.name,
              price: i.price,
              food_type: i.food_type,
              description: i.description,
              is_available: i.is_available,
            }))
          })));
          setMenuChoice('manual');
        }
      });
    }
  }, [editBusinessId]);

  // Google Maps link coordinate extractor
  const handleMapsLinkChange = (url: string) => {
    setFormData(prev => ({ ...prev, google_maps_url: url }));
    if (errors.google_maps_url) {
      setErrors(prev => {
        const copy = { ...prev };
        delete copy.google_maps_url;
        return copy;
      });
    }

    if (!url.trim()) {
      setMapsExtracted(false);
      return;
    }

    const res = parseGoogleMapsLink(url);
    if (res.isValid && res.coordinates) {
      setFormData(prev => ({
        ...prev,
        latitude: res.coordinates!.latitude,
        longitude: res.coordinates!.longitude,
      }));
      setMapsExtracted(true);
    } else {
      setMapsExtracted(false);
    }
  };

  // Autosave Draft
  const saveDraftToDatabase = async (_showNotification = false) => {
    if (!formData.name.trim()) return;

    try {
      setIsSavingDraft(true);
      let savedBiz: Business;

      if (isPersistedInDb) {
        savedBiz = await zipbiApi.updateBusiness(businessId, {
          ...formData,
          status: 'draft',
        });
      } else {
        savedBiz = await zipbiApi.createBusiness({
          id: businessId,
          ...formData,
          status: 'draft',
          created_by: user?.id,
        });
        setBusinessId(savedBiz.id);
        setIsPersistedInDb(true);
      }

      setLastSavedTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    } catch (e) {
      console.error('Error saving draft:', e);
    } finally {
      setIsSavingDraft(false);
    }
  };

  // Step Validation
  const validateStep = (currentStep: number): boolean => {
    const newErrors: Record<string, string> = {};

    if (currentStep === 1) {
      if (!formData.name.trim()) newErrors.name = 'Business name is required';
      if (!formData.category) newErrors.category = 'Category is required';
      if (!formData.shop_timings || !formData.shop_timings.trim()) {
        newErrors.shop_timings = 'Both opening time and closing time are required';
      }
    } else if (currentStep === 2) {
      if (!formData.google_maps_url.trim()) {
        newErrors.google_maps_url = 'Google Maps link is required';
      } else if (!isValidGoogleMapsUrl(formData.google_maps_url)) {
        newErrors.google_maps_url = 'Please enter a valid Google Maps link (e.g. https://maps.app.goo.gl/...)';
      }
      if (!formData.locality || !formData.locality.trim()) {
        newErrors.locality = 'Locality is required';
      }
    } else if (currentStep === 3) {
      if (!formData.cover_image_storage_path && !formData.cover_photo_url) {
        newErrors.photo = 'A business cover photo is required. Please upload a clear photo.';
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleNextStep = async () => {
    if (!validateStep(step)) return;
    await saveDraftToDatabase();
    setStep(prev => Math.min(5, prev + 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePrevStep = () => {
    setStep(prev => Math.max(1, prev - 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Menu Handling
  const handleAddManualCategory = () => {
    if (!newCatName.trim()) return;
    setCategories(prev => [...prev, { name: newCatName.trim(), items: [] }]);
    setNewCatName('');
    setIsAddCatOpen(false);
  };

  const handleAddManualItem = () => {
    if (!itemForm.name.trim() || itemForm.price < 0) return;
    setCategories(prev => {
      const copy = [...prev];
      if (!copy[selectedCatIdx]) return prev;
      copy[selectedCatIdx].items.push({
        name: itemForm.name.trim(),
        price: itemForm.price,
        food_type: itemForm.food_type,
        description: itemForm.description.trim(),
        is_available: true,
      });
      return copy;
    });
    setItemForm({ name: '', price: 0, food_type: 'veg', description: '' });
    setIsAddItemOpen(false);
  };

  const [parseResultErrors, setParseResultErrors] = useState<string[]>([]);

  const handleParseMenu = () => {
    if (!pasteMenuText.trim()) return;
    const res = parseMenuText(pasteMenuText);
    setParsedPreview(res.categories);
    setParseResultErrors(res.errors);
  };

  const parsedPreviewErrorsCount = parsedPreview?.reduce(
    (acc, c) => acc + c.items.filter(i => i.hasError || i.price <= 0 || !i.name.trim()).length,
    0
  ) || 0;

  const handleApplyParsedMenu = () => {
    if (!parsedPreview || parsedPreviewErrorsCount > 0) return;
    setCategories(parsedPreview);
    setMenuChoice('manual');
    setParsedPreview(null);
    setParseResultErrors([]);
  };

  // Submit Business for Review
  const handleSubmitForReview = async () => {
    setSubmissionError(null);
    if (!validateStep(1) || !validateStep(2) || !validateStep(3)) {
      setSubmissionError('Please complete all required business information before submitting.');
      return;
    }

    try {
      setIsSubmitting(true);
      let targetId = businessId;

      if (!isPersistedInDb) {
        const created = await zipbiApi.createBusiness({
          id: targetId,
          ...formData,
          status: 'draft',
          created_by: user?.id,
        });
        targetId = created.id;
        setBusinessId(created.id);
        setIsPersistedInDb(true);
      } else {
        await zipbiApi.updateBusiness(targetId, formData);
      }

      // Import structured menu if categories exist
      if (categories.length > 0 && targetId) {
        await zipbiApi.importParsedMenu(targetId, categories);
      }

      // Submit for review via secure RPC
      await zipbiApi.submitNormalAdminBusiness(targetId);

      // Confetti celebration
      confetti({
        particleCount: 80,
        spread: 60,
        origin: { y: 0.6 },
      });

      setIsSubmittedSuccess(true);
    } catch (e: any) {
      console.error('Submission failed:', e);
      setSubmissionError(e.message || 'Failed to submit business for review');
    } finally {
      setIsSubmitting(false);
    }
  };

  // ===========================================================================
  // SUBMISSION SUCCESS VIEW
  // ===========================================================================
  if (isSubmittedSuccess) {
    return (
      <div className="max-w-md mx-auto py-12 px-4 text-center space-y-6 animate-fade-in">
        <div className="w-16 h-16 rounded-full bg-teal-50 border-2 border-teal-200 flex items-center justify-center text-teal-600 mx-auto animate-bounce">
          <CheckCircle className="w-8 h-8" />
        </div>

        <div className="space-y-2">
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            Business Submitted Successfully!
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
            "{formData.name}" in {formData.locality} has been submitted to the Super Admin review queue. You will receive an in-app notification as soon as it is reviewed and approved.
          </p>
        </div>

        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 text-left space-y-2 text-xs">
          <div className="flex justify-between text-slate-600">
            <span>Status</span>
            <span className="font-bold text-amber-600 uppercase tracking-wider">Under Review</span>
          </div>
          <div className="flex justify-between text-slate-600">
            <span>Locality</span>
            <span className="font-bold text-slate-900">{formData.locality}</span>
          </div>
          <div className="flex justify-between text-slate-600">
            <span>Price Category</span>
            <span className="font-semibold text-slate-800">{formatPriceLevel(formData.price_level) || 'Not specified'}</span>
          </div>
          {formData.menu_pdf_drive_link && (
            <div className="flex justify-between text-slate-600">
              <span>PDF Menu Card</span>
              <span className="font-semibold text-teal-700 flex items-center gap-1">
                <FileCheck className="w-3.5 h-3.5" /> Attached
              </span>
            </div>
          )}
          {categories.length > 0 && (
            <div className="flex justify-between text-slate-600">
              <span>Structured Menu</span>
              <span className="font-semibold text-slate-800">
                {categories.reduce((acc, c) => acc + c.items.length, 0)} items across {categories.length} categories
              </span>
            </div>
          )}
        </div>

        <div className="pt-2 flex flex-col sm:flex-row gap-3">
          <Button
            onClick={() => navigate('/admin/listings')}
            variant="primary"
            size="lg"
            className="flex-1 justify-center bg-[#0D9488] hover:bg-[#0f766e] text-white font-bold rounded-xl"
          >
            Go to My Listings
          </Button>
          <Button
            onClick={() => {
              // Reset wizard
              setStep(1);
              setBusinessId(crypto.randomUUID());
              setIsPersistedInDb(false);
              setFormData({
                name: '',
                category: 'Cafe',
                description: '',
                phone: '',
                price_level: null,
                shop_timings: '9:00 AM – 10:00 PM',
                address: '',
                locality: 'RS Puram',
                google_maps_url: '',
                latitude: 11.0168,
                longitude: 76.9558,
                cover_photo_url: '',
                cover_photo_drive_id: '',
                cover_image_storage_path: '',
                cover_photo_preview_url: '',
                menu_pdf_drive_link: '',
                menu_pdf_drive_id: '',
                menu_pdf_storage_path: '',
                menu_pdf_preview_url: '',
              });
              setCategories([]);
              setIsSubmittedSuccess(false);
            }}
            variant="secondary"
            size="lg"
            className="flex-1 justify-center rounded-xl"
          >
            Submit Another
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto space-y-6 pb-16">
      {/* Top Header */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => navigate('/admin/home')}
          className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Home</span>
        </button>

        {/* Live Autosave Indicator */}
        <div className="flex items-center gap-2">
          {isSavingDraft ? (
            <span className="text-[11px] text-teal-600 font-semibold flex items-center gap-1 animate-pulse">
              <RefreshCw className="w-3 h-3 animate-spin" /> Saving draft...
            </span>
          ) : lastSavedTime ? (
            <span className="text-[11px] text-slate-400">
              Draft saved at {lastSavedTime}
            </span>
          ) : null}
        </div>
      </div>

      {/* Wizard Step Progress Tracker */}
      <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 shadow-2xs">
        <div className="flex items-center justify-between relative">
          <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-0.5 bg-slate-100 z-0" />
          {[1, 2, 3, 4, 5].map((s) => {
            const isCompleted = s < step;
            const isCurrent = s === step;
            return (
              <div key={s} className="relative z-10 flex flex-col items-center">
                <button
                  type="button"
                  onClick={() => {
                    if (s < step) setStep(s);
                  }}
                  disabled={s > step}
                  className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                    isCompleted
                      ? 'bg-teal-600 text-white shadow-xs cursor-pointer'
                      : isCurrent
                      ? 'bg-teal-50 text-teal-800 border-2 border-teal-600 font-black ring-4 ring-teal-50'
                      : 'bg-white text-slate-400 border border-slate-200'
                  }`}
                >
                  {isCompleted ? <Check className="w-4 h-4 stroke-[3]" /> : s}
                </button>
                <span className="text-[10px] sm:text-[11px] font-semibold mt-1 text-slate-500 hidden sm:block">
                  {s === 1 && 'Info'}
                  {s === 2 && 'Location'}
                  {s === 3 && 'Photo'}
                  {s === 4 && 'Menu'}
                  {s === 5 && 'Submit'}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 1. STEP 1: BUSINESS INFORMATION                                          */}
      {/* ========================================================================= */}
      {step === 1 && (
        <Card className="p-4 sm:p-6 space-y-4 animate-fade-in">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Basic Business Information
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Enter core business details for this café.
            </p>
          </div>

          <div className="space-y-3 pt-1">
            {/* Business Name */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Business Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                placeholder="e.g. Rolling Dough Cafe"
                className="w-full text-xs sm:text-sm bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-800 placeholder-slate-400 focus:outline-none focus:border-teal-500 shadow-2xs"
              />
              {errors.name && <p className="text-[11px] text-rose-500 mt-1">{errors.name}</p>}
            </div>

            {/* Category Dropdown */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Business Category <span className="text-rose-500">*</span>
              </label>
              <select
                value={formData.category}
                onChange={(e) => setFormData(prev => ({ ...prev, category: e.target.value }))}
                className="w-full text-xs sm:text-sm bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-800 focus:outline-none focus:border-teal-500 shadow-2xs"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>

            {/* Shop Timings (Compulsory, Simple Opening & Closing) */}
            <div className="pt-1">
              <ShopTimingsInput
                value={formData.shop_timings}
                onChange={(val) => {
                  setFormData(prev => ({ ...prev, shop_timings: val }));
                  if (errors.shop_timings) {
                    setErrors(prev => {
                      const copy = { ...prev };
                      delete copy.shop_timings;
                      return copy;
                    });
                  }
                }}
                error={errors.shop_timings}
                required={true}
              />
            </div>

            {/* Price Category (Card Selector) */}
            <div className="pt-1">
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold text-slate-700">
                  Price Category
                </label>
                {formData.price_level && (
                  <button
                    type="button"
                    onClick={() => setFormData(prev => ({ ...prev, price_level: null }))}
                    className="text-[11px] text-teal-600 hover:text-teal-700 font-semibold underline"
                  >
                    Clear selection
                  </button>
                )}
              </div>
              <p className="text-[11px] text-slate-400 mb-2.5">
                {formData.price_level 
                  ? `Selected: ${formatPriceLevel(formData.price_level)}`
                  : 'Select price category'}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {PRICE_LEVEL_OPTIONS.map((opt) => {
                  const isSelected = formData.price_level === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        setFormData(prev => ({
                          ...prev,
                          price_level: isSelected ? null : opt.value,
                        }));
                      }}
                      className={`p-3 text-left rounded-xl border transition-all flex items-start justify-between group ${
                        isSelected
                          ? 'bg-teal-50/80 border-teal-500 ring-2 ring-teal-500/10 shadow-xs'
                          : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/50'
                      }`}
                    >
                      <div className="pr-2">
                        <span className={`text-xs font-bold block ${isSelected ? 'text-teal-900' : 'text-slate-800'}`}>
                          {opt.label}
                        </span>
                        <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                          {opt.description}
                        </p>
                      </div>
                      <div className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                        isSelected ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-300 bg-white group-hover:border-slate-400'
                      }`}>
                        {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Contact Number */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Contact Number
              </label>
              <input
                type="tel"
                value={formData.phone}
                onChange={(e) => setFormData(prev => ({ ...prev, phone: e.target.value }))}
                placeholder="e.g. +91 98765 43210"
                className="w-full text-xs sm:text-sm bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-800 placeholder-slate-400 focus:outline-none focus:border-teal-500 shadow-2xs"
              />
            </div>

            {/* Description */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Description
              </label>
              <textarea
                value={formData.description}
                onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                placeholder="A short description about the atmosphere, specialty brews, seating..."
                rows={3}
                className="w-full text-xs sm:text-sm bg-white border border-slate-200 rounded-xl p-3 text-slate-800 placeholder-slate-400 focus:outline-none focus:border-teal-500 shadow-2xs"
              />
            </div>
          </div>

          <Button
            onClick={handleNextStep}
            variant="primary"
            size="lg"
            className="w-full justify-center bg-[#0D9488] hover:bg-[#0f766e] text-white font-bold py-3 rounded-xl mt-4"
          >
            Continue to Location →
          </Button>
        </Card>
      )}

      {/* ========================================================================= */}
      {/* 2. STEP 2: LOCATION                                                       */}
      {/* ========================================================================= */}
      {step === 2 && (
        <Card className="p-4 sm:p-6 space-y-4 animate-fade-in">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Location & Geolocation
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Provide Google Maps link and locality in Coimbatore.
            </p>
          </div>

          <div className="space-y-4 pt-1">
            {/* Google Maps Link (REQUIRED) */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold text-slate-700">
                  Google Maps Share Link <span className="text-rose-500">*</span>
                </label>
                {mapsExtracted && (
                  <span className="text-[11px] text-teal-600 font-semibold flex items-center gap-1">
                    <Check className="w-3 h-3" /> Coordinates Extracted
                  </span>
                )}
              </div>
              <input
                type="url"
                value={formData.google_maps_url}
                onChange={(e) => handleMapsLinkChange(e.target.value)}
                placeholder="https://maps.app.goo.gl/... or https://google.com/maps/..."
                className={`w-full text-xs sm:text-sm bg-white border rounded-xl px-3.5 py-2.5 text-slate-800 placeholder-slate-400 focus:outline-none shadow-2xs ${
                  errors.google_maps_url ? 'border-rose-300 focus:border-rose-500' : 'border-slate-200 focus:border-teal-500'
                }`}
              />
              {errors.google_maps_url && (
                <p className="text-[11px] text-rose-500 mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" /> {errors.google_maps_url}
                </p>
              )}
              <div className="mt-1.5 p-2.5 bg-slate-50 border border-slate-100 rounded-xl text-[11px] text-slate-500 flex items-start gap-2">
                <Info className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                <span>
                  <strong>Instructions:</strong> Open Google Maps, find the business, tap <strong>Share</strong> and paste the link here.
                </span>
              </div>
            </div>

            {/* Locality (Searchable Combobox with Custom Locality) */}
            <SearchableLocalityCombobox
              value={formData.locality}
              onChange={(loc) => {
                setFormData(prev => ({ ...prev, locality: loc }));
                if (errors.locality) {
                  setErrors(prev => {
                    const copy = { ...prev };
                    delete copy.locality;
                    return copy;
                  });
                }
              }}
              error={errors.locality}
              label="Locality in Coimbatore"
              required={true}
            />

            {/* Complete Address */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Complete Address
              </label>
              <input
                type="text"
                value={formData.address}
                onChange={(e) => setFormData(prev => ({ ...prev, address: e.target.value }))}
                placeholder="e.g. 123, Avinashi Road"
                className="w-full text-xs sm:text-sm bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-800 placeholder-slate-400 focus:outline-none focus:border-teal-500 shadow-2xs"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Door number, building, street, or landmark.
              </p>
            </div>

            {/* Interactive Leaflet Map Preview */}
            <div className="pt-2">
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Pin Location on Map
                </label>
                <span className="text-[11px] text-slate-500 font-mono bg-slate-50 px-2 py-0.5 rounded-md border border-slate-200">
                  {formData.latitude.toFixed(4)}, {formData.longitude.toFixed(4)}
                </span>
              </div>
              <div className="rounded-xl overflow-hidden border border-slate-200 shadow-2xs">
                <LocationPickerMap
                  latitude={formData.latitude}
                  longitude={formData.longitude}
                  onLocationChange={(lat: number, lng: number) => {
                    setFormData(prev => ({ ...prev, latitude: lat, longitude: lng }));
                    setIsPinAdjusted(true);
                  }}
                  height="210px"
                />
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                {isPinAdjusted 
                  ? '✓ Pin position updated.' 
                  : 'Drag or click on the map if you need to fine-tune the café entrance pin.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 pt-3">
            <Button
              onClick={handlePrevStep}
              variant="secondary"
              size="lg"
              className="flex-1 justify-center rounded-xl"
            >
              ← Back
            </Button>
            <Button
              onClick={handleNextStep}
              variant="primary"
              size="lg"
              className="flex-1 justify-center bg-[#0D9488] hover:bg-[#0f766e] text-white font-bold rounded-xl"
            >
              Continue to Photos →
            </Button>
          </div>
        </Card>
      )}

      {/* ========================================================================= */}
      {/* 3. STEP 3: BUSINESS PHOTOS                                               */}
      {/* ========================================================================= */}
      {step === 3 && (
        <Card className="p-4 sm:p-6 space-y-4 animate-fade-in">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Business Cover Photo
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Upload a clear photo of the café or restaurant. This image will appear in the ZipBi business directory.
            </p>
          </div>

          <div className="pt-1">
            <CoverPhotoUpload
              storagePath={formData.cover_image_storage_path}
              previewUrl={formData.cover_photo_preview_url || formData.cover_photo_url}
              legacyUrl={formData.cover_photo_drive_id ? formData.cover_photo_url : null}
              adminId={user?.id || 'admin'}
              businessId={businessId}
              error={errors.photo}
              onUploadSuccess={({ storagePath, previewUrl }) => {
                setFormData(prev => ({
                  ...prev,
                  cover_image_storage_path: storagePath,
                  cover_photo_preview_url: previewUrl,
                  cover_photo_url: previewUrl,
                }));
                setPhotoAccessible(true);
                if (errors.photo) {
                  setErrors(prev => {
                    const copy = { ...prev };
                    delete copy.photo;
                    return copy;
                  });
                }
              }}
              onRemove={() => {
                setFormData(prev => ({
                  ...prev,
                  cover_image_storage_path: '',
                  cover_photo_preview_url: '',
                  cover_photo_url: '',
                }));
                setPhotoAccessible(false);
              }}
            />
          </div>

          <div className="flex items-center gap-3 pt-3">
            <Button
              onClick={handlePrevStep}
              variant="secondary"
              size="lg"
              className="flex-1 justify-center rounded-xl"
            >
              ← Back
            </Button>
            <Button
              onClick={handleNextStep}
              variant="primary"
              size="lg"
              className="flex-1 justify-center bg-[#0D9488] hover:bg-[#0f766e] text-white font-bold rounded-xl"
            >
              Continue to Menu →
            </Button>
          </div>
        </Card>
      )}

      {/* ========================================================================= */}
      {/* 4. STEP 4: MENU (STRUCTURED & PDF MENU CARD)                             */}
      {/* ========================================================================= */}
      {step === 4 && (
        <Card className="p-4 sm:p-6 space-y-6 animate-fade-in">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Menu
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Attach a Google Drive PDF menu card, create a structured menu catalog, or both.
            </p>
          </div>

          {/* SECTION A: ATTACH MENU CARD (PDF) */}
          <div className="p-4 rounded-2xl border-2 border-slate-200/90 bg-slate-50/50 space-y-3.5">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0 border border-rose-200">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                  Menu Card (PDF)
                </h3>
                <p className="text-[11px] text-slate-400">
                  Upload the café's menu card in PDF format.
                </p>
              </div>
            </div>

            <PdfMenuUpload
              storagePath={formData.menu_pdf_storage_path}
              previewUrl={formData.menu_pdf_preview_url || formData.menu_pdf_drive_link}
              legacyUrl={formData.menu_pdf_drive_id ? formData.menu_pdf_drive_link : null}
              adminId={user?.id || 'admin'}
              businessId={businessId}
              onUploadSuccess={({ storagePath, previewUrl }) => {
                setFormData(prev => ({
                  ...prev,
                  menu_pdf_storage_path: storagePath,
                  menu_pdf_preview_url: previewUrl,
                  menu_pdf_drive_link: previewUrl,
                }));
                setPdfAccessible(true);
              }}
              onRemove={() => {
                setFormData(prev => ({
                  ...prev,
                  menu_pdf_storage_path: '',
                  menu_pdf_preview_url: '',
                  menu_pdf_drive_link: '',
                }));
                setPdfAccessible(false);
              }}
            />
          </div>

          {/* SECTION B: STRUCTURED TEXT MENU */}
          <div className="p-4 rounded-2xl border-2 border-slate-200/90 bg-white space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center shrink-0 border border-teal-200">
                  <UtensilsCrossed className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                    Structured Menu Catalog
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Add individual items with prices and dietary tags.
                  </p>
                </div>
              </div>

              {categories.length > 0 && (
                <span className="text-xs font-bold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-full">
                  {categories.reduce((acc, c) => acc + c.items.length, 0)} items ({categories.length} categories)
                </span>
              )}
            </div>

            {categories.length === 0 && menuChoice === 'none' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setMenuChoice('manual')}
                  className="p-3.5 rounded-xl border border-slate-200 hover:border-teal-500 hover:bg-teal-50/20 text-left transition-all group"
                >
                  <h4 className="text-xs font-bold text-slate-800 group-hover:text-teal-700">
                    + Add Manually
                  </h4>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Create categories and add items one by one.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setMenuChoice('paste')}
                  className="p-3.5 rounded-xl border border-slate-200 hover:border-indigo-500 hover:bg-indigo-50/20 text-left transition-all group"
                >
                  <h4 className="text-xs font-bold text-slate-800 group-hover:text-indigo-700">
                    Paste Menu Text
                  </h4>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Paste raw text to parse categories and items automatically.
                  </p>
                </button>
              </div>
            ) : menuChoice === 'paste' ? (
              /* Paste Menu Interface */
              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">Paste Raw Menu</span>
                  <button
                    type="button"
                    onClick={() => setMenuChoice('none')}
                    className="text-xs text-teal-600 font-bold hover:underline"
                  >
                    Cancel
                  </button>
                </div>
                <textarea
                  value={pasteMenuText}
                  onChange={(e) => setPasteMenuText(e.target.value)}
                  placeholder={`CATEGORY: Hot Coffee\nEspresso - 100\nCappuccino - 140\n\nCATEGORY: Bites\nGarlic Bread - 120`}
                  rows={6}
                  className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-800 focus:outline-none focus:border-teal-500"
                />
                <Button
                  type="button"
                  onClick={handleParseMenu}
                  variant="primary"
                  size="sm"
                  className="bg-indigo-600 hover:bg-indigo-700 text-white"
                >
                  Parse Formatted Text
                </Button>

                {parsedPreview && (
                  <div className="p-3 bg-indigo-50 rounded-xl border border-indigo-200 space-y-2 text-xs">
                    <p className="font-bold text-indigo-900">
                      Parsed {parsedPreview.length} Categories ({parsedPreview.reduce((acc, c) => acc + c.items.length, 0)} Items)
                    </p>

                    {parsedPreviewErrorsCount > 0 && (
                      <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-xs space-y-1">
                        <p className="font-bold flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>{parsedPreviewErrorsCount} item(s) have missing or invalid prices (₹0).</span>
                        </p>
                        <p className="text-[11px] text-rose-600">
                          Please correct them in the text box above (format: &quot;Item Name - Price&quot;) before applying.
                        </p>
                        {parseResultErrors.length > 0 && (
                          <ul className="list-disc pl-4 text-[10px] space-y-0.5 mt-1 text-rose-600">
                            {parseResultErrors.slice(0, 3).map((e, idx) => (
                              <li key={idx}>{e}</li>
                            ))}
                            {parseResultErrors.length > 3 && (
                              <li>...and {parseResultErrors.length - 3} more issues</li>
                            )}
                          </ul>
                        )}
                      </div>
                    )}

                    <Button
                      type="button"
                      onClick={handleApplyParsedMenu}
                      variant="primary"
                      size="sm"
                      disabled={parsedPreviewErrorsCount > 0}
                      className={parsedPreviewErrorsCount > 0 ? 'bg-slate-300 text-slate-500 cursor-not-allowed' : 'bg-teal-600 text-white'}
                    >
                      {parsedPreviewErrorsCount > 0 ? `Fix ${parsedPreviewErrorsCount} Item(s) to Apply` : 'Apply Parsed Menu'}
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              /* Manual Menu List */
              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between">
                  <Button
                    type="button"
                    onClick={() => setIsAddCatOpen(true)}
                    variant="secondary"
                    size="sm"
                    icon={<Plus className="w-3.5 h-3.5" />}
                  >
                    Add Category
                  </Button>
                  <button
                    type="button"
                    onClick={() => setMenuChoice('paste')}
                    className="text-xs text-teal-600 font-bold hover:underline"
                  >
                    Switch to Paste Menu
                  </button>
                </div>

                <div className="space-y-3">
                  {categories.map((cat, cIdx) => (
                    <div key={cIdx} className="border border-slate-200 rounded-xl p-3 bg-slate-50/50 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-900">{cat.name} ({cat.items.length})</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCatIdx(cIdx);
                              setIsAddItemOpen(true);
                            }}
                            className="text-[11px] font-bold text-teal-600 hover:underline"
                          >
                            + Add Item
                          </button>
                          <button
                            type="button"
                            onClick={() => setCategories(prev => prev.filter((_, idx) => idx !== cIdx))}
                            className="text-slate-400 hover:text-rose-500"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="divide-y divide-slate-100 bg-white rounded-lg border border-slate-200">
                        {cat.items.length === 0 ? (
                          <p className="p-2.5 text-[11px] text-slate-400 italic">No items yet in this category.</p>
                        ) : (
                          cat.items.map((item, iIdx) => (
                            <div key={iIdx} className="p-2 px-3 flex items-center justify-between text-xs">
                              <div>
                                <span className="font-semibold text-slate-800">{item.name}</span>
                                <span className="text-[11px] text-slate-400 ml-2">₹{item.price}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setCategories(prev => {
                                    const copy = [...prev];
                                    copy[cIdx].items = copy[cIdx].items.filter((_, idx) => idx !== iIdx);
                                    return copy;
                                  });
                                }}
                                className="text-slate-300 hover:text-rose-500"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 pt-2">
            <Button
              onClick={handlePrevStep}
              variant="secondary"
              size="lg"
              className="flex-1 justify-center rounded-xl"
            >
              ← Back
            </Button>
            <Button
              onClick={handleNextStep}
              variant="primary"
              size="lg"
              className="flex-1 justify-center bg-[#0D9488] hover:bg-[#0f766e] text-white font-bold rounded-xl"
            >
              Continue to Review →
            </Button>
          </div>
        </Card>
      )}

      {/* ========================================================================= */}
      {/* 5. STEP 5: REVIEW & SUBMIT                                               */}
      {/* ========================================================================= */}
      {step === 5 && (
        <Card className="p-4 sm:p-6 space-y-4 animate-fade-in">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Review & Submit
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Check all details before submitting for Super Admin review.
            </p>
          </div>

          {/* Business Preview Card */}
          <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 flex items-center gap-3">
            <img
              src={formData.cover_photo_preview_url || formData.cover_photo_url}
              alt={formData.name}
              className="w-16 h-16 rounded-xl object-cover shrink-0 border border-slate-200"
            />
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 truncate">
                {formData.name}
              </h3>
              <p className="text-xs text-slate-500 truncate">
                {formData.category} • {formData.locality}
              </p>
              <p className="text-[11px] text-teal-700 font-bold mt-0.5">
                {formatPriceLevel(formData.price_level) || 'Price category not specified'}
              </p>
            </div>
          </div>

          {/* Section Summary Checklist */}
          <div className="divide-y divide-slate-100 text-xs">
            {/* Section 1: Business Info */}
            <div className="py-3 flex items-center justify-between">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 text-emerald-600 font-semibold">
                  <CheckCircle className="w-4 h-4" />
                  <span className="text-slate-800">Basic Information</span>
                </div>
                <p className="text-[11px] text-slate-400 pl-6">
                  {formData.name} ({formData.category}) • Timings: {formData.shop_timings} • Price: {formatPriceLevel(formData.price_level) || 'Not specified'}
                </p>
              </div>
              <button
                onClick={() => setStep(1)}
                className="text-teal-600 font-bold hover:underline"
              >
                Edit
              </button>
            </div>

            {/* Section 2: Location */}
            <div className="py-3 flex items-center justify-between">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 text-emerald-600 font-semibold">
                  <CheckCircle className="w-4 h-4" />
                  <span className="text-slate-800">Location ({formData.locality})</span>
                </div>
                <p className="text-[11px] text-slate-400 pl-6 truncate max-w-xs">
                  Maps: {formData.google_maps_url ? 'Provided' : 'Missing'} • Address: {formData.address ? formData.address : 'Not provided'}
                </p>
              </div>
              <button
                onClick={() => setStep(2)}
                className="text-teal-600 font-bold hover:underline"
              >
                Edit
              </button>
            </div>

            {/* Section 3: Photos */}
            <div className="py-3 flex items-center justify-between">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 text-emerald-600 font-semibold">
                  <CheckCircle className="w-4 h-4" />
                  <span className="text-slate-800">Cover Photo</span>
                </div>
                <p className="text-[11px] text-slate-400 pl-6">
                  {formData.cover_image_storage_path ? 'Uploaded to Supabase private storage' : 'Cover photo verified'}
                </p>
              </div>
              <button
                onClick={() => setStep(3)}
                className="text-teal-600 font-bold hover:underline"
              >
                Edit
              </button>
            </div>

            {/* Section 4: Menu */}
            <div className="py-3 flex items-center justify-between">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 text-emerald-600 font-semibold">
                  <CheckCircle className="w-4 h-4" />
                  <span className="text-slate-800">Menu</span>
                </div>
                <p className="text-[11px] text-slate-400 pl-6">
                  {formData.menu_pdf_drive_link ? 'PDF Menu Card attached • ' : ''}
                  {categories.length > 0 
                    ? `${categories.reduce((acc, c) => acc + c.items.length, 0)} items catalog` 
                    : formData.menu_pdf_drive_link ? 'No text items' : 'No menu added'}
                </p>
              </div>
              <button
                onClick={() => setStep(4)}
                className="text-teal-600 font-bold hover:underline"
              >
                Edit
              </button>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="space-y-2 pt-3">
            {submissionError && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                <span className="font-medium">{submissionError}</span>
              </div>
            )}
            <Button
              onClick={handleSubmitForReview}
              variant="primary"
              size="lg"
              isLoading={isSubmitting}
              icon={<Send className="w-4 h-4" />}
              className="w-full justify-center bg-[#0D9488] hover:bg-[#0f766e] text-white font-bold py-3.5 rounded-xl shadow-xs"
            >
              Submit for Review
            </Button>

            <Button
              onClick={async () => {
                await saveDraftToDatabase(true);
                navigate('/admin/home');
              }}
              variant="secondary"
              size="lg"
              icon={<FileText className="w-4 h-4" />}
              className="w-full justify-center rounded-xl"
            >
              Save as Draft
            </Button>
          </div>
        </Card>
      )}

      {/* Manual Category Modal */}
      {isAddCatOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl p-5 max-w-sm w-full space-y-3">
            <h3 className="font-bold text-sm text-slate-900">Add Category</h3>
            <input
              type="text"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="e.g. Hot Coffees, Cold Brews"
              className="w-full text-xs border border-slate-200 rounded-xl p-2.5"
            />
            <div className="flex gap-2">
              <Button onClick={() => setIsAddCatOpen(false)} variant="secondary" size="sm" className="flex-1">
                Cancel
              </Button>
              <Button onClick={handleAddManualCategory} variant="primary" size="sm" className="flex-1 bg-[#0D9488] text-white">
                Add
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Manual Item Modal */}
      {isAddItemOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl p-5 max-w-sm w-full space-y-3">
            <h3 className="font-bold text-sm text-slate-900">Add Menu Item</h3>
            <input
              type="text"
              value={itemForm.name}
              onChange={(e) => setItemForm(prev => ({ ...prev, name: e.target.value }))}
              placeholder="Item name (e.g. Cappuccino)"
              className="w-full text-xs border border-slate-200 rounded-xl p-2.5"
            />
            <input
              type="number"
              value={itemForm.price || ''}
              onChange={(e) => setItemForm(prev => ({ ...prev, price: parseFloat(e.target.value) || 0 }))}
              placeholder="Price (₹)"
              className="w-full text-xs border border-slate-200 rounded-xl p-2.5"
            />
            <select
              value={itemForm.food_type}
              onChange={(e) => setItemForm(prev => ({ ...prev, food_type: e.target.value as FoodType }))}
              className="w-full text-xs border border-slate-200 rounded-xl p-2.5"
            >
              <option value="veg">Vegetarian (Veg)</option>
              <option value="non-veg">Non-Vegetarian</option>
              <option value="egg">Contains Egg</option>
              <option value="vegan">Vegan</option>
            </select>
            <div className="flex gap-2">
              <Button onClick={() => setIsAddItemOpen(false)} variant="secondary" size="sm" className="flex-1">
                Cancel
              </Button>
              <Button onClick={handleAddManualItem} variant="primary" size="sm" className="flex-1 bg-[#0D9488] text-white">
                Add Item
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
