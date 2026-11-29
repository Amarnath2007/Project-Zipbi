import React, { useState, useEffect } from 'react';
import { useNavigate, Link, useParams, useLocation } from 'react-router-dom';
import { ArrowLeft, Check, ChevronRight, Save, Send, AlertCircle } from 'lucide-react';
import { zipbiApi } from '@/lib/supabase/client';
import { Button } from '@/components/shared/Button';
import { Card } from '@/components/shared/Card';
import { isValidGoogleMapsUrl } from '@/lib/utils/maps';
import { Step1BasicInfo } from './Step1BasicInfo';
import { Step2Location } from './Step2Location';
import { Step3OperatingHours } from './Step3OperatingHours';
import { Step4Photos } from './Step4Photos';
import { Step5Menu, LocalCategory } from './Step5Menu';
import { PriceLevel, WeeklyOperatingHours, Business } from '@/types';
import { getDisplayTimings } from '@/lib/utils/formatters';

const INITIAL_HOURS: WeeklyOperatingHours = {
  monday: { isOpen: true, open: '09:00', close: '22:00' },
  tuesday: { isOpen: true, open: '09:00', close: '22:00' },
  wednesday: { isOpen: true, open: '09:00', close: '22:00' },
  thursday: { isOpen: true, open: '09:00', close: '22:00' },
  friday: { isOpen: true, open: '09:00', close: '23:00' },
  saturday: { isOpen: true, open: '09:00', close: '23:00' },
  sunday: { isOpen: true, open: '10:00', close: '22:00' },
};

const DEFAULT_CATEGORIES: LocalCategory[] = [
  {
    id: 'cat-1',
    name: 'Coffee & Brews',
    items: [
      { id: 'i-1', name: 'Signature Filter Coffee', description: 'Traditional South Indian chicory blend', price: 90, food_type: 'veg', is_available: true },
      { id: 'i-2', name: 'Iced Americano', description: 'Double shot over ice', price: 130, food_type: 'veg', is_available: true },
    ],
  },
  {
    id: 'cat-2',
    name: 'Snacks & Bites',
    items: [
      { id: 'i-3', name: 'Cheese Garlic Toast', description: 'Toasted baguette with herb butter and mozzarella', price: 140, food_type: 'veg', is_available: true },
    ],
  },
];

export const AddEditBusinessPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { id } = useParams<{ id?: string }>();
  const isEditMode = Boolean(id);
  const isReviewOrigin = location.pathname.includes('/reviews');

  const [currentStep, setCurrentStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoadingExisting, setIsLoadingExisting] = useState(isEditMode);
  const [existingBusiness, setExistingBusiness] = useState<Business | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [tempBizId] = useState(() => id || crypto.randomUUID());

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    category: '',
    description: '',
    phone: '',
    price_level: null as PriceLevel | null,
    address: '',
    locality: 'RS Puram',
    google_maps_url: '',
    latitude: 11.0094,
    longitude: 76.9485,
    opening_hours: INITIAL_HOURS,
    shop_timings: '9:00 AM – 10:00 PM',
    cover_photo_url: '',
    cover_photo_drive_id: undefined as string | undefined,
    cover_image_storage_path: undefined as string | undefined,
    menu_pdf_drive_link: '' as string | undefined,
    menu_pdf_drive_id: undefined as string | undefined,
    menu_pdf_storage_path: undefined as string | undefined,
  });

  const [categories, setCategories] = useState<LocalCategory[]>(DEFAULT_CATEGORIES);

  // Load existing business in edit mode
  useEffect(() => {
    if (!id) return;
    let isMounted = true;

    async function loadListing() {
      setIsLoadingExisting(true);
      try {
        const [biz, cats] = await Promise.all([
          zipbiApi.getBusinessById(id!),
          zipbiApi.getMenuCategories(id!),
        ]);

        if (!isMounted) return;

        if (biz) {
          setExistingBusiness(biz);
          setFormData({
            name: biz.name || '',
            category: biz.category || 'Cafe',
            description: biz.description || '',
            phone: biz.phone || '',
            price_level: biz.price_level || null,
            address: biz.address || '',
            locality: biz.locality || 'RS Puram',
            google_maps_url: biz.google_maps_url || '',
            latitude: biz.latitude || 11.0094,
            longitude: biz.longitude || 76.9485,
            opening_hours: biz.opening_hours || INITIAL_HOURS,
            shop_timings: biz.shop_timings || getDisplayTimings(biz) || '9:00 AM – 10:00 PM',
            cover_photo_url: biz.cover_photo_url || '',
            cover_photo_drive_id: biz.cover_photo_drive_id,
            cover_image_storage_path: biz.cover_image_storage_path || undefined,
            menu_pdf_drive_link: biz.menu_pdf_drive_link || '',
            menu_pdf_drive_id: biz.menu_pdf_drive_id || undefined,
            menu_pdf_storage_path: biz.menu_pdf_storage_path || undefined,
          });

          if (cats && cats.length > 0) {
            setCategories(cats.map(c => ({
              id: c.id,
              name: c.name,
              items: (c.items || []).map(i => ({
                id: i.id,
                name: i.name,
                description: i.description || '',
                price: i.price,
                food_type: i.food_type,
                is_available: i.is_available,
              }))
            })));
          }
        }
      } catch (err) {
        console.error('Failed to load business details for editing:', err);
      } finally {
        if (isMounted) setIsLoadingExisting(false);
      }
    }

    loadListing();

    return () => {
      isMounted = false;
    };
  }, [id]);

  const updateFormData = (fields: Partial<typeof formData>) => {
    setFormData(prev => ({ ...prev, ...fields }));
    // Clear relevant error
    const newErrors = { ...errors };
    Object.keys(fields).forEach(k => delete newErrors[k]);
    setErrors(newErrors);
  };

  const steps = [
    { number: 1, title: 'Basic Information' },
    { number: 2, title: 'Location' },
    { number: 3, title: 'Shop Timings' },
    { number: 4, title: 'Photos' },
    { number: 5, title: 'Menu' },
  ];

  const validateStep = (step: number): boolean => {
    const errs: Record<string, string> = {};

    if (step === 1) {
      if (!formData.name.trim()) errs.name = 'Business name is required';
      if (!formData.category.trim()) errs.category = 'Business category is required';
    } else if (step === 2) {
      if (!formData.google_maps_url.trim()) {
        errs.google_maps_url = 'Google Maps share link is required';
      } else if (!isValidGoogleMapsUrl(formData.google_maps_url.trim())) {
        errs.google_maps_url = 'Please enter a valid Google Maps URL (maps.app.goo.gl or google.com/maps)';
      }
      if (!formData.locality.trim()) errs.locality = 'Locality is required';
    } else if (step === 3) {
      if (!formData.shop_timings || !formData.shop_timings.trim()) {
        errs.shop_timings = 'Both opening time and closing time are required';
      }
    } else if (step === 4) {
      if (!formData.cover_photo_url) errs.cover_photo_url = 'A verified cover photo link is required';
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleNext = () => {
    if (validateStep(currentStep)) {
      setCurrentStep(prev => Math.min(prev + 1, 5));
    }
  };

  const handleBack = () => {
    setCurrentStep(prev => Math.max(prev - 1, 1));
  };

  const handleSave = async (publishDirectly: boolean) => {
    // Validate required steps before saving
    if (!formData.name.trim()) {
      setCurrentStep(1);
      setErrors({ name: 'Business name is required' });
      return;
    }
    if (!formData.google_maps_url.trim() || !isValidGoogleMapsUrl(formData.google_maps_url.trim())) {
      setCurrentStep(2);
      setErrors({ google_maps_url: 'Valid Google Maps share link is required' });
      return;
    }
    if (!formData.locality.trim()) {
      setCurrentStep(2);
      setErrors({ locality: 'Locality is required' });
      return;
    }
    if (!formData.shop_timings || !formData.shop_timings.trim()) {
      setCurrentStep(3);
      setErrors({ shop_timings: 'Both opening time and closing time are required' });
      return;
    }

    try {
      setIsSubmitting(true);

      if (isEditMode && id) {
        // --- EDIT EXISTING BUSINESS (In-Place Update) ---
        const updatedStatus = publishDirectly ? 'published' : (existingBusiness?.status || 'submitted');
        
        await zipbiApi.updateBusiness(id, {
          name: formData.name.trim(),
          category: formData.category || 'Cafe',
          description: formData.description,
          phone: formData.phone,
          price_level: formData.price_level,
          address: formData.address || null,
          locality: formData.locality,
          google_maps_url: formData.google_maps_url,
          latitude: formData.latitude,
          longitude: formData.longitude,
          shop_timings: formData.shop_timings,
          opening_hours: formData.opening_hours,
          cover_photo_url: formData.cover_photo_url || 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=800',
          cover_photo_drive_id: formData.cover_photo_drive_id,
          menu_pdf_drive_link: formData.menu_pdf_drive_link || null,
          menu_pdf_drive_id: formData.menu_pdf_drive_id || null,
          status: updatedStatus,
          approved_at: publishDirectly ? new Date().toISOString() : existingBusiness?.approved_at,
        }, categories);

        if (isReviewOrigin) {
          navigate(`/super-admin/reviews/${id}`);
        } else {
          navigate(`/super-admin/businesses/${id}`);
        }
        return;
      }

      // --- CREATE NEW BUSINESS ---
      const created = await zipbiApi.createBusiness({
        name: formData.name,
        category: formData.category || 'Cafe',
        description: formData.description,
        phone: formData.phone,
        price_level: formData.price_level,
        address: formData.address || undefined,
        locality: formData.locality,
        google_maps_url: formData.google_maps_url,
        latitude: formData.latitude,
        longitude: formData.longitude,
        shop_timings: formData.shop_timings,
        opening_hours: formData.opening_hours,
        cover_photo_url: formData.cover_photo_url || 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=800',
        cover_photo_drive_id: formData.cover_photo_drive_id,
        menu_pdf_drive_link: formData.menu_pdf_drive_link || undefined,
        menu_pdf_drive_id: formData.menu_pdf_drive_id || undefined,
      }, publishDirectly);

      if (categories.length > 0) {
        await zipbiApi.importParsedMenu(created.id, categories);
      }

      navigate(`/super-admin/businesses/${created.id}`);
    } catch (err: any) {
      console.error(err);
      alert(err.message || 'Error saving business listing');
    } finally {
      setIsSubmitting(false);
    }
  };

  const backDestination = isReviewOrigin && id
    ? `/super-admin/reviews/${id}`
    : isEditMode && id
    ? `/super-admin/businesses/${id}`
    : '/super-admin/businesses';

  const backLabel = isReviewOrigin
    ? 'Back to Review'
    : isEditMode
    ? 'Back to Business Details'
    : 'Back to Businesses';

  if (isLoadingExisting) {
    return (
      <div className="max-w-5xl mx-auto py-16 text-center text-slate-400 text-sm">
        Loading business listing for editing...
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Top back navigation */}
      <div className="flex items-center justify-between">
        <Link
          to={backDestination}
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{backLabel}</span>
        </Link>
        {isEditMode && existingBusiness && (
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-teal-50 text-teal-800 border border-teal-200">
            Editing Listing: {existingBusiness.name}
          </span>
        )}
      </div>

      {/* Stepper Wizard Bar */}
      <Card className="p-4 bg-white border border-slate-200/90 shadow-xs">
        <div className="flex items-center justify-between overflow-x-auto">
          {steps.map((s, index) => {
            const isCompleted = currentStep > s.number;
            const isCurrent = currentStep === s.number;

            return (
              <React.Fragment key={s.number}>
                <div 
                  onClick={() => {
                    if (s.number < currentStep || validateStep(currentStep)) {
                      setCurrentStep(s.number);
                    }
                  }}
                  className={`flex items-center gap-2.5 cursor-pointer shrink-0 transition-opacity ${
                    isCurrent ? 'opacity-100' : isCompleted ? 'opacity-85' : 'opacity-40'
                  }`}
                >
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                      isCompleted
                        ? 'bg-emerald-600 text-white'
                        : isCurrent
                        ? 'bg-teal-700 text-white ring-4 ring-teal-100'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {isCompleted ? <Check className="w-4 h-4" /> : s.number}
                  </div>
                  <span className={`text-xs font-semibold whitespace-nowrap ${
                    isCurrent ? 'text-slate-900' : 'text-slate-500'
                  }`}>
                    {s.title}
                  </span>
                </div>

                {index < steps.length - 1 && (
                  <div className="w-8 sm:w-16 h-px bg-slate-200 mx-2 shrink-0 hidden sm:block" />
                )}
              </React.Fragment>
            );
          })}
        </div>
      </Card>

      {/* Active Step Content Form */}
      <Card className="p-6 sm:p-8 bg-white border border-slate-200/90 shadow-xs min-h-[420px]">
        {currentStep === 1 && (
          <Step1BasicInfo
            formData={formData}
            updateFormData={updateFormData}
            errors={errors}
          />
        )}
        {currentStep === 2 && (
          <Step2Location
            formData={formData}
            updateFormData={updateFormData}
            errors={errors}
          />
        )}
        {currentStep === 3 && (
          <Step3OperatingHours
            formData={formData}
            updateFormData={updateFormData}
            errors={errors}
          />
        )}
        {currentStep === 4 && (
          <Step4Photos
            formData={formData}
            updateFormData={updateFormData}
            errors={errors}
            businessId={id || tempBizId}
          />
        )}
        {currentStep === 5 && (
          <Step5Menu
            categories={categories}
            setCategories={setCategories}
          />
        )}
      </Card>

      {/* Wizard Footer Controls */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
        <div className="flex items-center gap-2 w-full sm:w-auto">
          {currentStep > 1 && (
            <Button
              type="button"
              variant="secondary"
              onClick={handleBack}
              disabled={isSubmitting}
            >
              Back
            </Button>
          )}

          <Button
            type="button"
            variant={isEditMode ? 'primary' : 'ghost'}
            onClick={() => handleSave(false)}
            isLoading={isSubmitting}
            icon={<Save className="w-4 h-4" />}
            className={isEditMode ? 'bg-teal-700 hover:bg-teal-800 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'}
          >
            {isEditMode ? 'Save Changes' : 'Save as Draft'}
          </Button>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
          {currentStep < 5 ? (
            <Button
              type="button"
              variant="secondary"
              onClick={handleNext}
              icon={<ChevronRight className="w-4 h-4" />}
            >
              Continue
            </Button>
          ) : (
            <Button
              type="button"
              variant="primary"
              onClick={() => handleSave(true)}
              isLoading={isSubmitting}
              icon={<Send className="w-4 h-4" />}
              className="bg-emerald-600 hover:bg-emerald-700 border-emerald-700 shadow-md"
            >
              {isEditMode ? 'Save & Publish' : 'Publish Business'}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};
