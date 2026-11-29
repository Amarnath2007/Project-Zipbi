import React, { useState, useRef } from 'react';
import { Upload, Image as ImageIcon, CheckCircle, AlertCircle, RefreshCw, Trash2, Camera, ShieldCheck } from 'lucide-react';
import { mediaStorage } from '@/lib/services/mediaStorage';
import { formatBytes } from '@/lib/utils/fileValidation';

interface CoverPhotoUploadProps {
  storagePath?: string | null;
  previewUrl?: string | null;
  legacyUrl?: string | null;
  adminId: string;
  businessId: string;
  onUploadSuccess: (res: { storagePath: string; previewUrl: string; width: number; height: number; fileSize: number }) => void;
  onRemove: () => void;
  disabled?: boolean;
  error?: string | null;
}

export const CoverPhotoUpload: React.FC<CoverPhotoUploadProps> = ({
  storagePath,
  previewUrl,
  legacyUrl,
  adminId,
  businessId,
  onUploadSuccess,
  onRemove,
  disabled = false,
  error = null,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [localError, setLocalError] = useState<string | null>(null);
  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null);
  const [fileMeta, setFileMeta] = useState<{ name: string; size: number; format: string } | null>(null);

  const displayUrl = previewUrl || legacyUrl;

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Reset input so same file can be selected again if needed
    e.target.value = '';

    setLocalError(null);
    setIsUploading(true);
    setUploadProgress(10);

    try {
      const res = await mediaStorage.uploadCoverPhotoSubmission(
        adminId,
        businessId,
        file,
        (progress) => setUploadProgress(progress)
      );

      setDimensions({ width: res.width, height: res.height });
      setFileMeta({ name: file.name, size: res.fileSize, format: res.format.toUpperCase() });

      onUploadSuccess({
        storagePath: res.storagePath,
        previewUrl: res.previewUrl,
        width: res.width,
        height: res.height,
        fileSize: res.fileSize,
      });
    } catch (err: any) {
      console.error('[CoverPhotoUpload] Error:', err);
      setLocalError(err.message || 'Failed to upload photo. Please try again.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleRemove = async () => {
    if (disabled || isUploading) return;
    if (storagePath) {
      await mediaStorage.deleteSubmissionFile('business-submissions', storagePath);
    }
    setDimensions(null);
    setFileMeta(null);
    setLocalError(null);
    onRemove();
  };

  return (
    <div className="space-y-3">
      {/* Hidden native file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/jpg,image/webp"
        onChange={handleFileSelected}
        className="hidden"
        disabled={disabled || isUploading}
      />

      {/* Main Container */}
      {displayUrl ? (
        /* Preview State */
        <div className="rounded-2xl border-2 border-slate-200 bg-white p-4 space-y-3.5 shadow-2xs">
          <div className="relative rounded-xl overflow-hidden bg-slate-100 border border-slate-200 aspect-video max-h-64 sm:max-h-72">
            <img
              src={displayUrl}
              alt="Cover Photo Preview"
              className="w-full h-full object-cover"
              onError={() => setLocalError('Failed to load image preview.')}
            />

            <div className="absolute top-2.5 right-2.5 flex items-center gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-500/90 text-white backdrop-blur-xs shadow-xs">
                <CheckCircle className="w-3.5 h-3.5" />
                {legacyUrl && !storagePath ? 'Legacy Photo' : 'Uploaded & Ready'}
              </span>
            </div>
          </div>

          {/* Details & Actions Bar */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pt-1">
            <div className="text-xs text-slate-500 space-y-0.5">
              <p className="font-bold text-slate-800 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-teal-600" />
                Verified Business Cover Photo
              </p>
              <p className="text-[11px] text-slate-400">
                {fileMeta
                  ? `${fileMeta.format} • ${formatBytes(fileMeta.size)} ${dimensions ? `• ${dimensions.width}x${dimensions.height}px` : ''}`
                  : storagePath ? 'Stored in Supabase Private Submissions' : 'Existing listing image'}
              </p>
            </div>

            {!disabled && (
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploading}
                  className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 px-3.5 py-2 rounded-xl transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Replace
                </button>
                <button
                  type="button"
                  onClick={handleRemove}
                  disabled={isUploading}
                  className="inline-flex items-center justify-center gap-1.5 text-xs font-bold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 px-3 py-2 rounded-xl transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Empty / Upload State */
        <div
          onClick={() => !disabled && !isUploading && fileInputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (disabled || isUploading) return;
            const file = e.dataTransfer.files?.[0];
            if (file) {
              const dt = new DataTransfer();
              dt.items.add(file);
              if (fileInputRef.current) {
                fileInputRef.current.files = dt.files;
                handleFileSelected({ target: fileInputRef.current } as any);
              }
            }
          }}
          className={`cursor-pointer group relative rounded-2xl border-2 border-dashed p-6 sm:p-8 text-center transition-all ${
            disabled
              ? 'border-slate-200 bg-slate-50 opacity-60 cursor-not-allowed'
              : error || localError
              ? 'border-rose-300 bg-rose-50/40 hover:bg-rose-50/60'
              : 'border-slate-300 hover:border-teal-500 bg-white hover:bg-teal-50/20'
          }`}
        >
          <div className="flex flex-col items-center justify-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center border border-teal-200 group-hover:scale-105 transition-transform">
              <Camera className="w-7 h-7" />
            </div>

            <div className="space-y-1">
              <p className="text-sm font-bold text-slate-800">
                Click to upload cover photo or drag & drop
              </p>
              <p className="text-xs text-slate-500 max-w-sm">
                Upload a high-quality photo of your café or storefront from your phone or computer.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 pt-1 text-[11px] font-semibold text-slate-500">
              <span className="bg-slate-100 px-2.5 py-1 rounded-full border border-slate-200">
                JPEG, JPG, WebP
              </span>
              <span className="bg-slate-100 px-2.5 py-1 rounded-full border border-slate-200">
                Max 5 MB
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Upload Progress Bar */}
      {isUploading && (
        <div className="p-3 bg-teal-50 border border-teal-200 rounded-xl space-y-1.5 animate-pulse">
          <div className="flex items-center justify-between text-xs font-bold text-teal-800">
            <span className="flex items-center gap-1.5">
              <Upload className="w-3.5 h-3.5 animate-bounce" />
              Validating & Uploading Cover Photo...
            </span>
            <span>{uploadProgress}%</span>
          </div>
          <div className="w-full bg-teal-200/60 h-2 rounded-full overflow-hidden">
            <div
              className="bg-teal-600 h-full rounded-full transition-all duration-300"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        </div>
      )}

      {/* Error Message */}
      {(localError || error) && (
        <p className="text-xs text-rose-500 font-medium flex items-center gap-1.5 mt-1.5 bg-rose-50 border border-rose-200 p-2.5 rounded-xl">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{localError || error}</span>
        </p>
      )}
    </div>
  );
};
