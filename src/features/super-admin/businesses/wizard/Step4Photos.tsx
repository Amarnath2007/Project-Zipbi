import React, { useState } from 'react';
import { Image as ImageIcon, CheckCircle, AlertCircle, RefreshCw, ExternalLink, FileText, Check } from 'lucide-react';
import { parseGoogleDriveUrl, validateImageUrl, parseGoogleDrivePdfUrl, validatePdfAccessibility } from '@/lib/utils/gdrive';
import { Button } from '@/components/shared/Button';

interface Step4Props {
  formData: {
    cover_photo_url: string;
    cover_photo_drive_id?: string;
    menu_pdf_drive_link?: string;
    menu_pdf_drive_id?: string;
  };
  updateFormData: (fields: Partial<Step4Props['formData']>) => void;
  errors: Record<string, string>;
}

export const Step4Photos: React.FC<Step4Props> = ({
  formData,
  updateFormData,
  errors,
}) => {
  const [inputUrl, setInputUrl] = useState(formData.cover_photo_url || '');
  const [isValidating, setIsValidating] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isValidated, setIsValidated] = useState(Boolean(formData.cover_photo_url));

  // PDF Menu Card state
  const [pdfInput, setPdfInput] = useState(formData.menu_pdf_drive_link || '');
  const [isTestingPdf, setIsTestingPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [pdfSuccess, setPdfSuccess] = useState(Boolean(formData.menu_pdf_drive_link));

  const handleValidateUrl = async (urlToTest: string) => {
    const trimmed = urlToTest.trim();
    if (!trimmed) {
      setValidationError('Please enter a Google Drive shareable link.');
      setIsValidated(false);
      return;
    }

    setIsValidating(true);
    setValidationError(null);

    const parseResult = parseGoogleDriveUrl(trimmed);
    if (!parseResult.isValid || !parseResult.directUrl) {
      setValidationError(parseResult.error || 'Invalid link format. Ensure the link is accessible.');
      setIsValidating(false);
      setIsValidated(false);
      return;
    }

    const resolvedUrl = parseResult.directUrl;
    const canLoad = await validateImageUrl(resolvedUrl);

    if (!canLoad) {
      setValidationError('Could not load image from this URL. If using Google Drive, make sure the link sharing setting is set to "Anyone with the link can view".');
      setIsValidating(false);
      setIsValidated(false);
      return;
    }

    // Success
    updateFormData({
      cover_photo_url: resolvedUrl,
      cover_photo_drive_id: parseResult.fileId,
    });
    setIsValidated(true);
    setIsValidating(false);
  };

  const handleValidatePdf = async () => {
    const trimmed = pdfInput.trim();
    if (!trimmed) {
      setPdfError('Please enter a Google Drive link for the menu PDF.');
      return;
    }

    setIsTestingPdf(true);
    setPdfError(null);

    const parsed = parseGoogleDrivePdfUrl(trimmed);
    if (!parsed.isValid || !parsed.fileId) {
      setPdfError(parsed.error || 'Invalid Google Drive link format.');
      setIsTestingPdf(false);
      return;
    }

    const check = await validatePdfAccessibility(parsed.fileId);
    if (!check.isAccessible) {
      setPdfError(check.error || 'PDF is not publicly accessible. Set sharing to "Anyone with the link can view".');
      setIsTestingPdf(false);
      return;
    }

    updateFormData({
      menu_pdf_drive_link: parsed.previewUrl || parsed.shareUrl || trimmed,
      menu_pdf_drive_id: parsed.fileId,
    });
    setPdfSuccess(true);
    setIsTestingPdf(false);
  };

  const samplePresets = [
    { label: 'Artisanal Cafe Interior', url: 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=800' },
    { label: 'Rustic Coffee Roastery', url: 'https://images.unsplash.com/photo-1554118811-1e0d58224f24?w=800' },
    { label: 'Modern Espresso Bar', url: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=800' },
    { label: 'Pastry & Bakery Display', url: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=800' },
  ];

  return (
    <div className="space-y-6 animate-fade-in max-w-2xl">
      <div>
        <h3 className="text-base font-bold text-slate-900">Step 4: Cover Photo (Google Drive Link)</h3>
        <p className="text-xs text-slate-500 mt-1">
          Provide a public Google Drive shareable link for the cafe's primary cover image.
        </p>
      </div>

      <div className="space-y-4">
        {/* Input link field */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Google Drive Shareable Link <span className="text-rose-500">*</span>
          </label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={inputUrl}
              onChange={(e) => {
                setInputUrl(e.target.value);
                setValidationError(null);
              }}
              placeholder="https://drive.google.com/file/d/1B2C3D.../view?usp=sharing"
              className="w-full text-sm bg-white border border-slate-200/90 rounded-xl px-3.5 py-2.5 text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/10 transition-all placeholder:text-slate-400"
            />
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => handleValidateUrl(inputUrl)}
              isLoading={isValidating}
              className="shrink-0"
            >
              Verify Link
            </Button>
          </div>
          {validationError && (
            <div className="flex items-start gap-1.5 mt-1.5 text-xs text-rose-500 font-medium">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{validationError}</span>
            </div>
          )}
          {errors.cover_photo_url && !validationError && (
            <p className="text-xs text-rose-500 mt-1 font-medium">{errors.cover_photo_url}</p>
          )}
          <p className="text-[11px] text-slate-400 mt-1">
            Important: Ensure Google Drive permission is set to <strong>"Anyone with the link can view"</strong>.
          </p>
        </div>

        {/* Quick Presets for Demo / Testing */}
        <div>
          <label className="block text-xs font-semibold text-slate-500 mb-1.5">
            Or select a preset cafe cover photo:
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {samplePresets.map((preset) => (
              <button
                type="button"
                key={preset.label}
                onClick={() => {
                  setInputUrl(preset.url);
                  handleValidateUrl(preset.url);
                }}
                className="text-left p-2 rounded-xl border border-slate-200 hover:border-teal-500 bg-white hover:bg-teal-50/50 transition-all text-[11px] text-slate-700 font-medium truncate"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Live Image Preview Card */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-2">
            Cover Photo Preview
          </label>
          {formData.cover_photo_url ? (
            <div className="relative rounded-2xl overflow-hidden border border-slate-200/90 shadow-xs bg-slate-50 group">
              <img
                src={formData.cover_photo_url}
                alt="Cover Preview"
                className="w-full h-56 object-cover"
                onError={() => {
                  setValidationError('Image failed to display. Please verify that the link has public permissions.');
                  setIsValidated(false);
                }}
              />
              <div className="absolute top-3 left-3 bg-white/90 backdrop-blur-xs text-emerald-700 px-2.5 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5 shadow-xs border border-emerald-200">
                <CheckCircle className="w-3.5 h-3.5" />
                <span>Verified Public Image</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  updateFormData({ cover_photo_url: '', cover_photo_drive_id: undefined });
                  setInputUrl('');
                  setIsValidated(false);
                }}
                className="absolute top-3 right-3 bg-slate-900/75 hover:bg-slate-900 text-white px-3 py-1 rounded-lg text-xs font-medium backdrop-blur-xs transition-colors"
              >
                Replace Photo
              </button>
            </div>
          ) : (
            <div className="h-48 border-2 border-dashed border-slate-200 rounded-2xl flex flex-col items-center justify-center p-6 text-center bg-slate-50/50">
              <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 flex items-center justify-center text-slate-400 mb-3 shadow-xs">
                <ImageIcon className="w-6 h-6" />
              </div>
              <p className="text-xs font-semibold text-slate-700">No cover photo loaded yet</p>
              <p className="text-[11px] text-slate-400 mt-1 max-w-xs">
                Enter your Google Drive shareable link above and click "Verify Link" to preview your image.
              </p>
            </div>
          )}
        </div>

        {/* SECTION: Google Drive Menu Card PDF */}
        <div className="pt-6 border-t border-slate-200/90 space-y-3">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-teal-600" />
            <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
              Google Drive PDF Menu Card
            </h4>
          </div>
          <p className="text-xs text-slate-500">
            Attach a link to a Google Drive PDF menu card for customers to view.
          </p>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={pdfInput}
              onChange={(e) => {
                setPdfInput(e.target.value);
                setPdfError(null);
                setPdfSuccess(false);
              }}
              placeholder="https://drive.google.com/file/d/.../view?usp=sharing"
              className="w-full text-sm bg-white border border-slate-200/90 rounded-xl px-3.5 py-2.5 text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/10 transition-all placeholder:text-slate-400"
            />
            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={isTestingPdf}
              onClick={handleValidatePdf}
              className="shrink-0"
            >
              {isTestingPdf ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin mr-1.5" />
                  Testing...
                </>
              ) : 'Verify PDF'}
            </Button>
          </div>

          {pdfError && (
            <p className="text-xs text-rose-500 font-medium flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{pdfError}</span>
            </p>
          )}

          {pdfSuccess && formData.menu_pdf_drive_link && (
            <div className="p-3 bg-teal-50/70 border border-teal-200 rounded-xl flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-teal-900">
                <Check className="w-4 h-4 text-teal-600" />
                <span>Verified Public PDF Menu Card</span>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={formData.menu_pdf_drive_link}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-teal-700 hover:text-teal-800 font-bold"
                >
                  <span>Open PDF</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                <button
                  type="button"
                  onClick={() => {
                    updateFormData({ menu_pdf_drive_link: undefined, menu_pdf_drive_id: undefined });
                    setPdfInput('');
                    setPdfSuccess(false);
                  }}
                  className="text-xs text-slate-400 hover:text-rose-600 font-medium ml-2"
                >
                  Remove
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
