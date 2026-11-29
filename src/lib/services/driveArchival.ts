import { supabase } from '@/lib/supabase/client';
import { mediaStorage } from './mediaStorage';
import { Business } from '@/types';

export interface ArchivalResult {
  success: boolean;
  driveFolderId?: string;
  coverDriveFileId?: string;
  menuDriveFileId?: string;
  error?: string;
}

/**
 * Service to coordinate Google Drive archival of original business media.
 * Google Drive acts strictly as an archival backup destination.
 * live website display is 100% powered by Supabase Storage.
 */
class DriveArchivalService {
  /**
   * Executes archival of original media to Google Drive after publication.
   * Is idempotent and non-blocking: never halts or degrades public publishing.
   */
  async archiveBusinessMedia(business: Business): Promise<ArchivalResult> {
    const businessId = business.id;
    const scriptUrl = import.meta.env.VITE_GOOGLE_APPS_SCRIPT_ARCHIVE_URL;
    const sharedSecret = import.meta.env.VITE_ARCHIVAL_SECRET || 'zipbi-archival-secure-token';

    try {
      // 1. Mark status as processing in database
      await this.updateStatus(businessId, 'processing');

      // 2. Verify files exist in submission storage
      if (!business.cover_image_storage_path) {
        // Legacy business without storage path: mark not_applicable
        await this.updateStatus(businessId, 'not_applicable', undefined, undefined, undefined, 'No submission media stored in Supabase Storage (legacy listing).');
        return { success: true };
      }

      // 3. Generate short-lived signed URLs for Google Apps Script to fetch
      const coverSignedUrl = await mediaStorage.getSignedUrl('business-submissions', business.cover_image_storage_path, 3600);
      let menuSignedUrl: string | undefined;
      if (business.menu_pdf_storage_path) {
        menuSignedUrl = await mediaStorage.getSignedUrl('menu-submissions', business.menu_pdf_storage_path, 3600);
      }

      // 4. Check if Apps Script Web App is configured
      if (!scriptUrl || scriptUrl.includes('your-apps-script-url')) {
        const errorMsg = 'Google Apps Script Web App URL not configured in VITE_GOOGLE_APPS_SCRIPT_ARCHIVE_URL. Original files remain safely preserved in Supabase private submission storage.';
        await this.updateStatus(businessId, 'failed', undefined, undefined, undefined, errorMsg);
        return { success: false, error: errorMsg };
      }

      // 5. Send archival dispatch payload to Google Apps Script
      const payload = {
        action: 'archive_business_media',
        secret: sharedSecret,
        businessId,
        businessName: business.name,
        locality: business.locality || 'Coimbatore',
        coverImageUrl: coverSignedUrl,
        coverImageExt: business.cover_image_storage_path.endsWith('.webp') ? 'webp' : 'jpg',
        menuPdfUrl: menuSignedUrl,
        menuPdfFileName: 'menu-original.pdf',
      };

      const response = await fetch(scriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // Google Apps Script redirects handle text/plain without preflight CORS blocks
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        throw new Error(`Google Apps Script responded with HTTP ${response.status}`);
      }

      const resJson = await response.json();

      if (!resJson.success) {
        throw new Error(resJson.error || 'Google Apps Script reported an archival failure.');
      }

      // 6. Record successful archival metadata in Supabase
      await this.updateStatus(
        businessId,
        'completed',
        resJson.folderId,
        resJson.coverFileId,
        resJson.menuFileId
      );

      return {
        success: true,
        driveFolderId: resJson.folderId,
        coverDriveFileId: resJson.coverFileId,
        menuDriveFileId: resJson.menuFileId,
      };
    } catch (err: any) {
      console.error('[DriveArchivalService] Archival error:', err);
      const errorMsg = err.message || 'Unknown error while archiving to Google Drive.';
      await this.updateStatus(businessId, 'failed', undefined, undefined, undefined, errorMsg);
      return { success: false, error: errorMsg };
    }
  }

  /**
   * Updates archival metadata in public.businesses via RPC or direct fallback.
   */
  private async updateStatus(
    businessId: string,
    status: 'pending' | 'processing' | 'completed' | 'failed' | 'not_applicable',
    driveFolderId?: string,
    coverDriveId?: string,
    menuDriveId?: string,
    errorMsg?: string
  ): Promise<void> {
    try {
      const { data: rpcData, error: rpcErr } = await supabase.rpc('update_media_archival_status', {
        p_business_id: businessId,
        p_status: status,
        p_drive_folder_id: driveFolderId || null,
        p_cover_drive_id: coverDriveId || null,
        p_menu_drive_id: menuDriveId || null,
        p_error: errorMsg || null,
      });

      if (!rpcErr && rpcData?.success) {
        return;
      }
    } catch {
      // Fallback if RPC is unavailable
    }

    // Fallback direct update
    await supabase.from('businesses').update({
      media_archival_status: status,
      drive_folder_id: driveFolderId || null,
      cover_image_drive_file_id: coverDriveId || null,
      menu_pdf_drive_file_id: menuDriveId || null,
      media_archived_at: status === 'completed' ? new Date().toISOString() : null,
      media_archival_error: errorMsg || null,
      updated_at: new Date().toISOString(),
    }).eq('id', businessId);
  }
}

export const driveArchival = new DriveArchivalService();
