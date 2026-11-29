export interface GDriveParseResult {
  isValid: boolean;
  fileId?: string;
  directUrl?: string;
  error?: string;
}

export function parseGoogleDriveUrl(url: string): GDriveParseResult {
  if (!url || typeof url !== 'string') {
    return { isValid: false, error: 'Please enter a valid URL' };
  }

  const cleanUrl = url.trim();

  // If already a direct image URL or non-drive image URL, allow it
  if (cleanUrl.match(/\.(jpeg|jpg|gif|png|webp)($|\?)/i) || cleanUrl.includes('images.unsplash.com')) {
    return {
      isValid: true,
      directUrl: cleanUrl,
    };
  }

  // Check Google Drive URL patterns
  // Pattern 1: https://drive.google.com/file/d/{FILE_ID}/view
  const fileDMatch = cleanUrl.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (fileDMatch && fileDMatch[1]) {
    const fileId = fileDMatch[1];
    return {
      isValid: true,
      fileId,
      directUrl: `https://lh3.googleusercontent.com/d/${fileId}`,
    };
  }

  // Pattern 2: https://drive.google.com/open?id={FILE_ID} or id={FILE_ID}
  const idMatch = cleanUrl.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idMatch && idMatch[1]) {
    const fileId = idMatch[1];
    return {
      isValid: true,
      fileId,
      directUrl: `https://lh3.googleusercontent.com/d/${fileId}`,
    };
  }

  // Pattern 3: direct lh3 Google content URL
  if (cleanUrl.includes('googleusercontent.com')) {
    return {
      isValid: true,
      directUrl: cleanUrl,
    };
  }

  return {
    isValid: false,
    error: 'Invalid Google Drive link. Please use a shareable link (e.g., https://drive.google.com/file/d/.../view?usp=sharing)',
  };
}

export async function validateImageUrl(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(true);
    img.onerror = () => resolve(false);
    img.src = url;
  });
}

export interface GDrivePdfParseResult {
  isValid: boolean;
  fileId?: string;
  previewUrl?: string;
  shareUrl?: string;
  error?: string;
}

export function parseGoogleDrivePdfUrl(url: string): GDrivePdfParseResult {
  if (!url || typeof url !== 'string') {
    return { isValid: false, error: 'Please enter a Google Drive link' };
  }

  const cleanUrl = url.trim();

  // Pattern 1: https://drive.google.com/file/d/{FILE_ID}/...
  const fileDMatch = cleanUrl.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (fileDMatch && fileDMatch[1]) {
    const fileId = fileDMatch[1];
    return {
      isValid: true,
      fileId,
      previewUrl: `https://drive.google.com/file/d/${fileId}/preview`,
      shareUrl: `https://drive.google.com/file/d/${fileId}/view?usp=sharing`,
    };
  }

  // Pattern 2: https://drive.google.com/open?id={FILE_ID} or id={FILE_ID}
  const idMatch = cleanUrl.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idMatch && idMatch[1]) {
    const fileId = idMatch[1];
    return {
      isValid: true,
      fileId,
      previewUrl: `https://drive.google.com/file/d/${fileId}/preview`,
      shareUrl: `https://drive.google.com/file/d/${fileId}/view?usp=sharing`,
    };
  }

  return {
    isValid: false,
    error: 'Invalid Google Drive link. Please use a standard share link (e.g. https://drive.google.com/file/d/.../view?usp=sharing)',
  };
}

/**
 * Validates whether the linked Google Drive PDF is publicly accessible
 * ("Anyone with the link - Viewer") by probing Google's image/thumbnail endpoint.
 */
export async function validatePdfAccessibility(fileId: string): Promise<{ isAccessible: boolean; error?: string }> {
  if (!fileId) return { isAccessible: false, error: 'Missing Google Drive file ID' };

  // Google Drive provides a thumbnail endpoint that returns 200 for public files, 403/404 for private/deleted
  const probeUrl = `https://lh3.googleusercontent.com/d/${fileId}`;

  const isAccessible = await validateImageUrl(probeUrl);
  if (isAccessible) {
    return { isAccessible: true };
  }

  // Fallback probe with drive.google.com thumbnail
  const fallbackProbeUrl = `https://drive.google.com/thumbnail?id=${fileId}&sz=w400`;
  const fallbackAccessible = await validateImageUrl(fallbackProbeUrl);
  if (fallbackAccessible) {
    return { isAccessible: true };
  }

  return {
    isAccessible: false,
    error: 'Google Drive file is private or restricted. Change General Access to "Anyone with the link – Viewer" in Google Drive.',
  };
}

