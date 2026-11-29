import { Business } from '@/types';
import { mediaStorage } from '@/lib/services/mediaStorage';

/**
 * Resolves the appropriate cover photo URL for a business.
 * Prioritizes optimized WebP variants from Supabase Storage,
 * with seamless backward-compatible fallback to legacy Google Drive URLs.
 */
export function getBusinessCoverUrl(
  business: Business,
  variant: 'thumb' | 'card' | 'detail' = 'card'
): string {
  if (variant === 'thumb' && business.cover_image_public_320_path) {
    return mediaStorage.getPublicUrl('business-public', business.cover_image_public_320_path);
  }

  if (variant === 'card' && business.cover_image_public_640_path) {
    return mediaStorage.getPublicUrl('business-public', business.cover_image_public_640_path);
  }

  if (variant === 'detail' && business.cover_image_public_1200_path) {
    return mediaStorage.getPublicUrl('business-public', business.cover_image_public_1200_path);
  }

  // Fallback to card if detail requested but only card available
  if (business.cover_image_public_640_path) {
    return mediaStorage.getPublicUrl('business-public', business.cover_image_public_640_path);
  }

  // Backward compatibility: use legacy cover photo URL
  return business.cover_photo_url || 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=800';
}

/**
 * Returns a responsive srcset string for high-DPI displays and varying screen sizes.
 */
export function getBusinessCoverSrcSet(business: Business): string | undefined {
  if (
    business.cover_image_public_320_path &&
    business.cover_image_public_640_path &&
    business.cover_image_public_1200_path
  ) {
    const s320 = mediaStorage.getPublicUrl('business-public', business.cover_image_public_320_path);
    const s640 = mediaStorage.getPublicUrl('business-public', business.cover_image_public_640_path);
    const s1200 = mediaStorage.getPublicUrl('business-public', business.cover_image_public_1200_path);
    return `${s320} 320w, ${s640} 640w, ${s1200} 1200w`;
  }
  return undefined;
}

/**
 * Resolves the public PDF menu card URL.
 * Prioritizes public Supabase Storage PDF, with fallback to legacy Google Drive PDF link.
 */
export function getBusinessMenuPdfUrl(business: Business): string | null {
  if (business.menu_pdf_public_path) {
    return mediaStorage.getPublicUrl('menu-public', business.menu_pdf_public_path);
  }
  return business.menu_pdf_drive_link || null;
}
