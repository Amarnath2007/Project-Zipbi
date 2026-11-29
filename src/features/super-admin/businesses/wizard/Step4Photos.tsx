import React, { useState } from 'react';
import { CoverPhotoUpload } from '@/components/shared/CoverPhotoUpload';
import { PdfMenuUpload } from '@/components/shared/PdfMenuUpload';

interface Step4Props {
  formData: {
    cover_photo_url: string;
    cover_photo_drive_id?: string;
    cover_image_storage_path?: string;
    menu_pdf_drive_link?: string;
    menu_pdf_drive_id?: string;
    menu_pdf_storage_path?: string;
  };
  updateFormData: (fields: Partial<Step4Props['formData']>) => void;
  errors: Record<string, string>;
  businessId?: string;
}

export const Step4Photos: React.FC<Step4Props> = ({
  formData,
  updateFormData,
  errors,
  businessId = 'super-admin-upload',
}) => {
  const [coverPreview, setCoverPreview] = useState(formData.cover_photo_url || '');
  const [menuPreview, setMenuPreview] = useState(formData.menu_pdf_drive_link || '');

  return (
    <div className="space-y-8 animate-fade-in max-w-2xl">
      <div>
        <h3 className="text-base font-bold text-slate-900">Step 4: Business Media & Menu PDF</h3>
        <p className="text-xs text-slate-500 mt-1">
          Directly upload the cover photo and official PDF menu card. Files are stored securely in Supabase Storage.
        </p>
      </div>

      {/* SECTION 1: COVER PHOTO DIRECT UPLOAD */}
      <div className="space-y-2">
        <label className="block text-xs font-bold text-slate-800">
          Business Cover Photo <span className="text-rose-500">*</span>
        </label>
        <CoverPhotoUpload
          storagePath={formData.cover_image_storage_path}
          previewUrl={coverPreview || formData.cover_photo_url}
          legacyUrl={formData.cover_photo_drive_id ? formData.cover_photo_url : null}
          adminId="super-admin"
          businessId={businessId}
          error={errors.cover_photo_url}
          onUploadSuccess={({ storagePath, previewUrl }) => {
            setCoverPreview(previewUrl);
            updateFormData({
              cover_image_storage_path: storagePath,
              cover_photo_url: previewUrl,
            });
          }}
          onRemove={() => {
            setCoverPreview('');
            updateFormData({
              cover_image_storage_path: '',
              cover_photo_url: '',
            });
          }}
        />
      </div>

      {/* SECTION 2: MENU PDF DIRECT UPLOAD */}
      <div className="space-y-2 pt-2 border-t border-slate-100">
        <label className="block text-xs font-bold text-slate-800">
          Menu Card (PDF) <span className="text-slate-400 font-normal">(Optional)</span>
        </label>
        <PdfMenuUpload
          storagePath={formData.menu_pdf_storage_path}
          previewUrl={menuPreview || formData.menu_pdf_drive_link}
          legacyUrl={formData.menu_pdf_drive_id ? formData.menu_pdf_drive_link : null}
          adminId="super-admin"
          businessId={businessId}
          onUploadSuccess={({ storagePath, previewUrl }) => {
            setMenuPreview(previewUrl);
            updateFormData({
              menu_pdf_storage_path: storagePath,
              menu_pdf_drive_link: previewUrl,
            });
          }}
          onRemove={() => {
            setMenuPreview('');
            updateFormData({
              menu_pdf_storage_path: '',
              menu_pdf_drive_link: '',
            });
          }}
        />
      </div>
    </div>
  );
};
