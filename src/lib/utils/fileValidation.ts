/**
 * File validation utilities for ZipBi Media Architecture.
 * Inspects both file metadata and binary magic bytes to guarantee security and data integrity.
 */

export interface ImageValidationResult {
  isValid: boolean;
  error?: string;
  width?: number;
  height?: number;
  format?: 'jpeg' | 'webp';
  fileSize?: number;
}

export interface PdfValidationResult {
  isValid: boolean;
  error?: string;
  fileSize?: number;
}

export const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Formats bytes into human-readable string (e.g., "1.4 MB", "340 KB")
 */
export function formatBytes(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
}

/**
 * Reads the first N bytes of a File/Blob as a Uint8Array
 */
async function readHeaderBytes(file: File, length = 16): Promise<Uint8Array> {
  const slice = file.slice(0, length);
  const arrayBuffer = await slice.arrayBuffer();
  return new Uint8Array(arrayBuffer);
}

/**
 * Validates a Cover Photo file:
 * - Max 5 MB
 * - Format: JPEG or WebP only (explicitly rejects SVG, PNG, GIF, executable files, etc.)
 * - Validates binary magic bytes
 * - Verifies image integrity and dimensions using browser image decoding
 */
export async function validateCoverPhotoFile(file: File): Promise<ImageValidationResult> {
  // 1. File size check
  if (!file) {
    return { isValid: false, error: 'No file selected.' };
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return { 
      isValid: false, 
      error: `File size exceeds 5 MB limit (Current: ${formatBytes(file.size)}). Please choose a smaller photo.` 
    };
  }
  if (file.size === 0) {
    return { isValid: false, error: 'The selected file is empty (0 bytes).' };
  }

  // 2. Binary signature check
  const header = await readHeaderBytes(file, 16);

  // Check for JPEG (FF D8 FF)
  const isJpeg = header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;

  // Check for WebP (RIFF .... WEBP)
  // Bytes 0-3: 'RIFF' (0x52, 0x49, 0x46, 0x46)
  // Bytes 8-11: 'WEBP' (0x57, 0x45, 0x42, 0x50)
  const isWebp =
    header[0] === 0x52 &&
    header[1] === 0x49 &&
    header[2] === 0x46 &&
    header[3] === 0x46 &&
    header[8] === 0x57 &&
    header[9] === 0x45 &&
    header[10] === 0x42 &&
    header[11] === 0x50;

  // Check for explicitly rejected formats
  // PNG: 89 50 4E 47
  const isPng = header[0] === 0x89 && header[1] === 0x50 && header[2] === 0x4e && header[3] === 0x47;
  if (isPng) {
    return {
      isValid: false,
      error: 'PNG format is not supported for cover photos. Please upload a JPEG, JPG, or WebP image.',
    };
  }

  // GIF: 47 49 46 38
  const isGif = header[0] === 0x47 && header[1] === 0x49 && header[2] === 0x46;
  if (isGif) {
    return {
      isValid: false,
      error: 'GIF format is not supported. Please upload a static JPEG or WebP image.',
    };
  }

  // SVG: <?xml or <svg
  const textHeader = new TextDecoder().decode(header.slice(0, 8)).toLowerCase();
  if (textHeader.startsWith('<?xml') || textHeader.startsWith('<svg')) {
    return {
      isValid: false,
      error: 'SVG vector format is not supported for cover photos.',
    };
  }

  if (!isJpeg && !isWebp) {
    return {
      isValid: false,
      error: 'Invalid image format. Only authentic JPEG, JPG, and WebP images under 5 MB are accepted.',
    };
  }

  const detectedFormat = isJpeg ? 'jpeg' : 'webp';

  // 3. Image dimensions & integrity check
  try {
    const dimensions = await new Promise<{ width: number; height: number }>((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve({ width: img.naturalWidth, height: img.naturalHeight });
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Corrupted image payload: unable to decode pixels.'));
      };
      img.src = url;
    });

    if (dimensions.width < 100 || dimensions.height < 100) {
      return {
        isValid: false,
        error: 'Image dimensions are too small (minimum 100x100 pixels required).',
      };
    }

    if (dimensions.width > 8000 || dimensions.height > 8000) {
      return {
        isValid: false,
        error: 'Image dimensions exceed maximum allowed limits (8000x8000 pixels).',
      };
    }

    return {
      isValid: true,
      width: dimensions.width,
      height: dimensions.height,
      format: detectedFormat,
      fileSize: file.size,
    };
  } catch (err: any) {
    return {
      isValid: false,
      error: err.message || 'Failed to decode image. The file may be damaged or invalid.',
    };
  }
}

/**
 * Validates a Menu PDF file:
 * - Max 5 MB
 * - Format: PDF only
 * - Validates binary magic bytes (%PDF)
 */
export async function validateMenuPdfFile(file: File): Promise<PdfValidationResult> {
  if (!file) {
    return { isValid: false, error: 'No PDF file selected.' };
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return {
      isValid: false,
      error: `PDF size exceeds 5 MB limit (Current: ${formatBytes(file.size)}). Please upload a compressed PDF.`,
    };
  }
  if (file.size === 0) {
    return { isValid: false, error: 'The selected PDF file is empty (0 bytes).' };
  }

  // Binary signature check: %PDF (25 50 44 46)
  const header = await readHeaderBytes(file, 8);
  const isPdf = header[0] === 0x25 && header[1] === 0x50 && header[2] === 0x44 && header[3] === 0x46;

  if (!isPdf) {
    return {
      isValid: false,
      error: 'Invalid document. The selected file is not an authentic PDF document.',
    };
  }

  return {
    isValid: true,
    fileSize: file.size,
  };
}
