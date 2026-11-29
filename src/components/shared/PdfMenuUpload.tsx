import React, { useState, useRef } from 'react';
import { FileText, Upload, CheckCircle, AlertCircle, RefreshCw, Trash2, ExternalLink, ShieldCheck } from 'lucide-react';
import { mediaStorage } from '@/lib/services/mediaStorage';
import { formatBytes } from '@/lib/utils/fileValidation';

interface PdfMenuUploadProps {
  storagePath?: string | null;
  previewUrl?: string | null;
  legacyUrl?: string | null;
  adminId: string;
  businessId: string;
  onUploadSuccess: (res: { storagePath: string; previewUrl: string; fileName: string; fileSize: number }) => void;
  onRemove: () => void;
  disabled?: boolean;
  error?: string | null;
}

export const PdfMenuUpload: React.FC<PdfMenuUploadProps> = ({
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
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileSize, setFileSize] = useState<number | null>(null);

  const displayUrl = previewUrl || legacyUrl;

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    e.target.value = '';
    setLocalError(null);
    setIsUploading(true);
    setUploadProgress(10);

    try {
      const res = await mediaStorage.uploadMenuPdfSubmission(
        adminId,
        businessId,
        file,
        (progress) => setUploadProgress(progress)
      );

      setFileName(res.fileName);
      setFileSize(res.fileSize);

      onUploadSuccess({
        storagePath: res.storagePath,
        previewUrl: res.previewUrl,
        fileName: res.fileName,
        fileSize: res.fileSize,
      });
    } catch (err: any) {
      console.error('[PdfMenuUpload] Error:', err);
      setLocalError(err.message || 'Failed to upload PDF menu.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleRemove = async () => {
    if (disabled || isUploading) return;
    if (storagePath) {
      await mediaStorage.deleteSubmissionFile('menu-submissions', storagePath);
    }
    setFileName(null);
    setFileSize(null);
    setLocalError(null);
    onRemove();
  };

  return (
    <div className="space-y-3">
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf"
        onChange={handleFileSelected}
        className="hidden"
        disabled={disabled || isUploading}
      />

      {displayUrl ? (
        /* Attached PDF View */
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-2xs">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0 border border-rose-200">
                <FileText className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h4 className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                    {fileName || (legacyUrl && !storagePath ? 'Legacy Google Drive PDF Menu' : 'Menu Card (PDF)')}
                  </h4>
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0">
                    <CheckCircle className="w-3 h-3" />
                    {legacyUrl && !storagePath ? 'Drive PDF' : 'Uploaded'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {fileSize ? formatBytes(fileSize) : 'Authentic PDF Document'} • {storagePath ? 'Private Submission Storage' : 'External Link'}
                </p>
              </div>
            </div>

            <a
              href={displayUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-bold text-teal-600 hover:text-teal-700 bg-teal-50 hover:bg-teal-100/70 border border-teal-200 px-3 py-1.5 rounded-xl transition-colors shrink-0"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Preview PDF</span>
            </a>
          </div>

          {!disabled && (
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-xl transition-colors"
              >
                <RefreshCw className="w-3 h-3" />
                Replace PDF
              </button>
              <button
                type="button"
                onClick={handleRemove}
                disabled={isUploading}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 px-3 py-1.5 rounded-xl transition-colors"
              >
                <Trash2 className="w-3 h-3" />
                Remove
              </button>
            </div>
          )}
        </div>
      ) : (
        /* Empty Upload Zone */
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
          className={`cursor-pointer group relative rounded-2xl border-2 border-dashed p-5 text-center transition-all ${
            disabled
              ? 'border-slate-200 bg-slate-50 opacity-60 cursor-not-allowed'
              : error || localError
              ? 'border-rose-300 bg-rose-50/40 hover:bg-rose-50/60'
              : 'border-slate-300 hover:border-teal-500 bg-white hover:bg-teal-50/20'
          }`}
        >
          <div className="flex flex-col items-center justify-center space-y-2.5">
            <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center border border-rose-200 group-hover:scale-105 transition-transform">
              <FileText className="w-5 h-5" />
            </div>

            <div>
              <p className="text-xs sm:text-sm font-bold text-slate-800">
                Click to upload PDF menu card or drag & drop
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Upload your café's official menu card in PDF format (Max 5 MB)
              </p>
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
              Validating & Uploading PDF...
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
