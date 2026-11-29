import { supabase } from '@/lib/supabase/client';
import { validateCoverPhotoFile, validateMenuPdfFile } from '@/lib/utils/fileValidation';

export interface UploadProgressCallback {
  (progress: number): void;
}

export interface CoverUploadResult {
  storagePath: string;
  previewUrl: string;
  fileSize: number;
  format: 'jpeg' | 'webp';
  width: number;
  height: number;
}

export interface PdfUploadResult {
  storagePath: string;
  previewUrl: string;
  fileName: string;
  fileSize: number;
}

export interface OptimizedVariants {
  thumb320: Blob;
  card640: Blob;
  detail1200: Blob;
}

/**
 * Service to manage Supabase Storage operations for business media.
 */
class MediaStorageService {
  /**
   * Generates a signed URL for viewing private files in submission buckets.
   */
  async getSignedUrl(bucket: 'business-submissions' | 'menu-submissions', path: string, expiresIn = 3600): Promise<string> {
    const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, expiresIn);
    if (error || !data?.signedUrl) {
      console.warn(`[MediaStorage] Failed to create signed URL for ${bucket}/${path}:`, error);
      // Fallback to object URL if public or fallback
      const { data: publicData } = supabase.storage.from(bucket).getPublicUrl(path);
      return publicData?.publicUrl || '';
    }
    return data.signedUrl;
  }

  /**
   * Gets the public URL for published assets in public buckets.
   */
  getPublicUrl(bucket: 'business-public' | 'menu-public', path: string): string {
    const { data } = supabase.storage.from(bucket).getPublicUrl(path);
    return data?.publicUrl || '';
  }

  /**
   * Uploads an original cover photo to the private `business-submissions` bucket.
   * Path: business-submissions/{admin_id}/{business_id}/cover/original.{ext}
   */
  async uploadCoverPhotoSubmission(
    adminId: string,
    businessId: string,
    file: File,
    onProgress?: UploadProgressCallback
  ): Promise<CoverUploadResult> {
    // 1. Thorough binary and format validation
    const validation = await validateCoverPhotoFile(file);
    if (!validation.isValid) {
      throw new Error(validation.error || 'Invalid cover photo.');
    }

    const ext = validation.format === 'webp' ? 'webp' : 'jpg';
    const storagePath = `${adminId}/${businessId}/cover/original.${ext}`;

    if (onProgress) onProgress(20);

    // 2. Upload to private submission bucket
    const { error: uploadError } = await supabase.storage
      .from('business-submissions')
      .upload(storagePath, file, {
        cacheControl: '3600',
        upsert: true,
        contentType: file.type || (ext === 'webp' ? 'image/webp' : 'image/jpeg'),
      });

    if (uploadError) {
      console.error('[MediaStorage] Cover photo upload failed:', uploadError);
      throw new Error(uploadError.message || 'Failed to upload cover photo to storage.');
    }

    if (onProgress) onProgress(80);

    // 3. Obtain signed URL for preview
    const previewUrl = await this.getSignedUrl('business-submissions', storagePath, 7200);

    if (onProgress) onProgress(100);

    return {
      storagePath,
      previewUrl,
      fileSize: file.size,
      format: validation.format || 'jpeg',
      width: validation.width || 0,
      height: validation.height || 0,
    };
  }

  /**
   * Uploads an original PDF menu to the private `menu-submissions` bucket.
   * Path: menu-submissions/{admin_id}/{business_id}/menu/original.pdf
   */
  async uploadMenuPdfSubmission(
    adminId: string,
    businessId: string,
    file: File,
    onProgress?: UploadProgressCallback
  ): Promise<PdfUploadResult> {
    // 1. Thorough binary and format validation
    const validation = await validateMenuPdfFile(file);
    if (!validation.isValid) {
      throw new Error(validation.error || 'Invalid menu PDF.');
    }

    const storagePath = `${adminId}/${businessId}/menu/original.pdf`;

    if (onProgress) onProgress(20);

    // 2. Upload to private submission bucket
    const { error: uploadError } = await supabase.storage
      .from('menu-submissions')
      .upload(storagePath, file, {
        cacheControl: '3600',
        upsert: true,
        contentType: 'application/pdf',
      });

    if (uploadError) {
      console.error('[MediaStorage] Menu PDF upload failed:', uploadError);
      throw new Error(uploadError.message || 'Failed to upload PDF menu to storage.');
    }

    if (onProgress) onProgress(80);

    // 3. Obtain signed URL for preview
    const previewUrl = await this.getSignedUrl('menu-submissions', storagePath, 7200);

    if (onProgress) onProgress(100);

    return {
      storagePath,
      previewUrl,
      fileName: file.name,
      fileSize: file.size,
    };
  }

  /**
   * Deletes a file from private submission storage when replaced or cancelled by admin.
   */
  async deleteSubmissionFile(bucket: 'business-submissions' | 'menu-submissions', path: string): Promise<void> {
    if (!path) return;
    try {
      await supabase.storage.from(bucket).remove([path]);
    } catch (err) {
      console.warn(`[MediaStorage] Error deleting ${bucket}/${path}:`, err);
    }
  }

  /**
   * Resizes an image file/blob to target width with WebP encoding using HTMLCanvasElement.
   * Preserves aspect ratio, bicubic smoothing, strips EXIF, and ensures high clarity.
   */
  private async resizeToWebp(img: HTMLImageElement, targetWidth: number, quality = 0.85): Promise<Blob> {
    const originalWidth = img.naturalWidth || img.width;
    const originalHeight = img.naturalHeight || img.height;

    // Do not upscale if original image is smaller than target width
    const width = Math.min(originalWidth, targetWidth);
    const height = Math.round((originalHeight / originalWidth) * width);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context not available.');

    // High quality scaling settings
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, width, height);

    return new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve(blob);
          } else {
            reject(new Error(`Failed to convert image to WebP at ${targetWidth}px width.`));
          }
        },
        'image/webp',
        quality
      );
    });
  }

  /**
   * Generates 3 WebP variants (320px, 640px, 1200px) from an image Blob/URL.
   */
  async generateWebpVariants(imageSource: Blob | string): Promise<OptimizedVariants> {
    const src = typeof imageSource === 'string' ? imageSource : URL.createObjectURL(imageSource);
    const img = new Image();
    img.crossOrigin = 'anonymous';

    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Failed to load image source for optimization.'));
      img.src = src;
    });

    try {
      const [thumb320, card640, detail1200] = await Promise.all([
        this.resizeToWebp(img, 320, 0.82),
        this.resizeToWebp(img, 640, 0.85),
        this.resizeToWebp(img, 1200, 0.88),
      ]);

      return { thumb320, card640, detail1200 };
    } finally {
      if (typeof imageSource !== 'string') {
        URL.revokeObjectURL(src);
      }
    }
  }

  /**
   * Fetches a file from private storage as a Blob.
   */
  async downloadSubmissionBlob(bucket: 'business-submissions' | 'menu-submissions', path: string): Promise<Blob> {
    const { data, error } = await supabase.storage.from(bucket).download(path);
    if (error || !data) {
      throw new Error(`Failed to download original media from ${bucket}/${path}: ${error?.message}`);
    }
    return data;
  }

  /**
   * Publishes optimized WebP variants and public PDF copy to public storage buckets.
   */
  async publishMedia(
    businessId: string,
    coverBlob: Blob,
    pdfBlob?: Blob | null
  ): Promise<{
    cover320Path: string;
    cover640Path: string;
    cover1200Path: string;
    menuPdfPath?: string;
    coverPublicUrl: string;
    menuPublicUrl?: string;
  }> {
    // 1. Generate 3 WebP variants
    const variants = await this.generateWebpVariants(coverBlob);

    const cover320Path = `${businessId}/cover-320.webp`;
    const cover640Path = `${businessId}/cover-640.webp`;
    const cover1200Path = `${businessId}/cover-1200.webp`;

    // 2. Upload variants to business-public bucket
    const uploadThumb = supabase.storage.from('business-public').upload(cover320Path, variants.thumb320, {
      contentType: 'image/webp',
      upsert: true,
      cacheControl: '31536000',
    });
    const uploadCard = supabase.storage.from('business-public').upload(cover640Path, variants.card640, {
      contentType: 'image/webp',
      upsert: true,
      cacheControl: '31536000',
    });
    const uploadDetail = supabase.storage.from('business-public').upload(cover1200Path, variants.detail1200, {
      contentType: 'image/webp',
      upsert: true,
      cacheControl: '31536000',
    });

    const [rThumb, rCard, rDetail] = await Promise.all([uploadThumb, uploadCard, uploadDetail]);
    if (rThumb.error) throw new Error(`Failed to upload 320px WebP: ${rThumb.error.message}`);
    if (rCard.error) throw new Error(`Failed to upload 640px WebP: ${rCard.error.message}`);
    if (rDetail.error) throw new Error(`Failed to upload 1200px WebP: ${rDetail.error.message}`);

    const coverPublicUrl = this.getPublicUrl('business-public', cover640Path);

    // 3. Upload PDF to menu-public bucket if present
    let menuPdfPath: string | undefined;
    let menuPublicUrl: string | undefined;

    if (pdfBlob) {
      menuPdfPath = `${businessId}/menu.pdf`;
      const { error: pdfErr } = await supabase.storage.from('menu-public').upload(menuPdfPath, pdfBlob, {
        contentType: 'application/pdf',
        upsert: true,
        cacheControl: '86400',
      });
      if (pdfErr) {
        console.warn('[MediaStorage] Non-fatal error publishing PDF menu:', pdfErr);
      } else {
        menuPublicUrl = this.getPublicUrl('menu-public', menuPdfPath);
      }
    }

    return {
      cover320Path,
      cover640Path,
      cover1200Path,
      menuPdfPath,
      coverPublicUrl,
      menuPublicUrl,
    };
  }

  /**
   * Deletes all media associated with a business across all 4 buckets (submissions & public).
   */
  async purgeAllBusinessMedia(business: {
    id: string;
    created_by?: string;
    cover_image_storage_path?: string | null;
    cover_image_public_320_path?: string | null;
    cover_image_public_640_path?: string | null;
    cover_image_public_1200_path?: string | null;
    menu_pdf_storage_path?: string | null;
    menu_pdf_public_path?: string | null;
  }): Promise<void> {
    const promises: Promise<any>[] = [];

    // 1. Submissions cleanup
    if (business.cover_image_storage_path) {
      promises.push(supabase.storage.from('business-submissions').remove([business.cover_image_storage_path]));
    }
    if (business.menu_pdf_storage_path) {
      promises.push(supabase.storage.from('menu-submissions').remove([business.menu_pdf_storage_path]));
    }

    // Also remove by folder pattern if admin id known
    if (business.created_by) {
      promises.push(
        supabase.storage.from('business-submissions').remove([
          `${business.created_by}/${business.id}/cover/original.jpg`,
          `${business.created_by}/${business.id}/cover/original.webp`,
        ]),
        supabase.storage.from('menu-submissions').remove([
          `${business.created_by}/${business.id}/menu/original.pdf`,
        ])
      );
    }

    // 2. Public cleanup
    const publicPaths = [
      business.cover_image_public_320_path || `${business.id}/cover-320.webp`,
      business.cover_image_public_640_path || `${business.id}/cover-640.webp`,
      business.cover_image_public_1200_path || `${business.id}/cover-1200.webp`,
    ].filter(Boolean) as string[];

    promises.push(supabase.storage.from('business-public').remove(publicPaths));

    if (business.menu_pdf_public_path || business.id) {
      promises.push(
        supabase.storage.from('menu-public').remove([
          business.menu_pdf_public_path || `${business.id}/menu.pdf`,
        ])
      );
    }

    await Promise.allSettled(promises);
  }
}

export const mediaStorage = new MediaStorageService();
