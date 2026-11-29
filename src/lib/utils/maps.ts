export interface MapsParseResult {
  isValid: boolean;
  coordinates: { latitude: number; longitude: number } | null;
  isShortLink: boolean;
  error?: string;
}

/**
 * Validates whether a provided string is a legitimate Google Maps URL.
 * Accepts full URLs, short share links (maps.app.goo.gl, goo.gl/maps),
 * and standard place/search links. Rejects random text or non-Google links.
 */
export function isValidGoogleMapsUrl(url: string): boolean {
  if (!url || typeof url !== 'string') return false;
  const clean = url.trim();

  // Basic URL shape check
  try {
    const parsed = new URL(clean);
    const host = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname.toLowerCase();

    // Support common Google Maps domains & URL shorteners
    if (
      host === 'maps.app.goo.gl' ||
      host === 'goo.gl' ||
      host.endsWith('.google.com') ||
      host.endsWith('.google.co.in') ||
      host === 'google.com' ||
      host === 'maps.google.com'
    ) {
      if (host === 'maps.app.goo.gl' || host === 'goo.gl') {
        return true;
      }
      return pathname.includes('/maps') || parsed.searchParams.has('q');
    }
  } catch (_) {
    // If string doesn't parse directly with URL, check regex for maps.app.goo.gl
    if (/^https?:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|www\.google\.[a-z.]+\/maps|maps\.google\.[a-z.]+)/i.test(clean)) {
      return true;
    }
  }

  return false;
}

/**
 * Extracts latitude and longitude from Google Maps URLs where encoded.
 */
export function extractCoordinatesFromMapsUrl(url: string): { latitude: number; longitude: number } | null {
  if (!url || typeof url !== 'string') return null;
  const clean = url.trim();

  // 1. @lat,lng pattern (most common in desktop and web links)
  // e.g. https://www.google.com/maps/@11.0168445,76.9558321,15z
  const atMatch = clean.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (atMatch && atMatch[1] && atMatch[2]) {
    const lat = parseFloat(atMatch[1]);
    const lng = parseFloat(atMatch[2]);
    if (!isNaN(lat) && !isNaN(lng)) {
      return { latitude: lat, longitude: lng };
    }
  }

  // 2. Query param ?q=lat,lng
  // e.g. https://maps.google.com/?q=11.0168,76.9558
  const qMatch = clean.match(/[?&]q=(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (qMatch && qMatch[1] && qMatch[2]) {
    const lat = parseFloat(qMatch[1]);
    const lng = parseFloat(qMatch[2]);
    if (!isNaN(lat) && !isNaN(lng)) {
      return { latitude: lat, longitude: lng };
    }
  }

  // 3. Query param ?ll=lat,lng
  const llMatch = clean.match(/[?&]ll=(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (llMatch && llMatch[1] && llMatch[2]) {
    const lat = parseFloat(llMatch[1]);
    const lng = parseFloat(llMatch[2]);
    if (!isNaN(lat) && !isNaN(lng)) {
      return { latitude: lat, longitude: lng };
    }
  }

  // 4. Place URL proto data !3d<lat>!4d<lng>
  // e.g. ...!1m18!...2sChIJ...!3d11.0168445!4d76.9558321
  const placeMatch = clean.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  if (placeMatch && placeMatch[1] && placeMatch[2]) {
    const lat = parseFloat(placeMatch[1]);
    const lng = parseFloat(placeMatch[2]);
    if (!isNaN(lat) && !isNaN(lng)) {
      return { latitude: lat, longitude: lng };
    }
  }

  // 5. destination=lat,lng
  const destMatch = clean.match(/destination=(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (destMatch && destMatch[1] && destMatch[2]) {
    const lat = parseFloat(destMatch[1]);
    const lng = parseFloat(destMatch[2]);
    if (!isNaN(lat) && !isNaN(lng)) {
      return { latitude: lat, longitude: lng };
    }
  }

  return null;
}

/**
 * Checks if a URL is a shortened Google Maps redirect link.
 */
export function isShortMapsUrl(url: string): boolean {
  if (!url) return false;
  return /maps\.app\.goo\.gl|goo\.gl\/maps/i.test(url);
}

/**
 * Full parsing result for a Google Maps input link.
 */
export function parseGoogleMapsLink(url: string): MapsParseResult {
  if (!url || !url.trim()) {
    return {
      isValid: false,
      coordinates: null,
      isShortLink: false,
      error: 'Google Maps link is required.',
    };
  }

  const clean = url.trim();
  const valid = isValidGoogleMapsUrl(clean);
  if (!valid) {
    return {
      isValid: false,
      coordinates: null,
      isShortLink: false,
      error: 'Please enter a valid Google Maps link (e.g. https://maps.app.goo.gl/... or https://google.com/maps/...).',
    };
  }

  const coords = extractCoordinatesFromMapsUrl(clean);
  const isShort = isShortMapsUrl(clean);

  return {
    isValid: true,
    coordinates: coords,
    isShortLink: isShort,
  };
}
