export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatRelativeTime(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (diffInSeconds < 60) {
    return 'Just now';
  }

  const diffInMinutes = Math.floor(diffInSeconds / 60);
  if (diffInMinutes < 60) {
    return `${diffInMinutes} minute${diffInMinutes > 1 ? 's' : ''} ago`;
  }

  const diffInHours = Math.floor(diffInMinutes / 60);
  if (diffInHours < 24) {
    return `${diffInHours} hour${diffInHours > 1 ? 's' : ''} ago`;
  }

  const isToday = now.toDateString() === date.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday = yesterday.toDateString() === date.toDateString();

  const timeString = date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

  if (isToday) {
    return `Today, ${timeString}`;
  }

  if (isYesterday) {
    return `Yesterday, ${timeString}`;
  }

  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDate(dateString: string): string {
  const date = new Date(dateString);
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(dateString: string): string {
  const date = new Date(dateString);
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatHeaderDate(): string {
  const date = new Date();
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export interface PriceLevelOption {
  value: 'budget' | 'mid_range' | 'premium' | 'luxury';
  label: string;
  description: string;
}

export const PRICE_LEVEL_OPTIONS: PriceLevelOption[] = [
  {
    value: 'budget',
    label: 'Budget-friendly',
    description: 'Affordable pricing.',
  },
  {
    value: 'mid_range',
    label: 'Mid-range',
    description: 'Moderate pricing.',
  },
  {
    value: 'premium',
    label: 'Premium',
    description: 'Higher-end pricing.',
  },
  {
    value: 'luxury',
    label: 'Luxury',
    description: 'Exclusive, high-end experience.',
  },
];

export function formatPriceLevel(level?: string | null): string {
  if (!level) return '';
  switch (level) {
    case 'budget':
    case '₹':
      return 'Budget-friendly';
    case 'mid_range':
    case '₹₹':
      return 'Mid-range';
    case 'premium':
    case '₹₹₹':
      return 'Premium';
    case 'luxury':
    case '₹₹₹₹':
      return 'Luxury';
    default:
      return level;
  }
}

/**
 * Converts a 24-hour time string ("09:00", "22:00") to 12-hour AM/PM format ("9:00 AM", "10:00 PM").
 */
export function format24To12(timeStr: string): string {
  if (!timeStr) return '';
  const [hStr, mStr] = timeStr.split(':');
  const h = parseInt(hStr, 10);
  const m = mStr ? mStr.padStart(2, '0') : '00';
  if (isNaN(h)) return timeStr;
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${m} ${period}`;
}

/**
 * Converts a 12-hour AM/PM string ("9:00 AM", "10:00 PM") to 24-hour time ("09:00", "22:00").
 */
export function parse12To24(timeStr?: string): string {
  if (!timeStr) return '';
  const clean = timeStr.trim().toUpperCase();
  const match = clean.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/);
  if (!match) {
    if (/^\d{1,2}:\d{2}$/.test(clean)) {
      const [h, m] = clean.split(':');
      return `${h.padStart(2, '0')}:${m}`;
    }
    return '';
  }
  let hour = parseInt(match[1], 10);
  const minute = match[2];
  const period = match[3];

  if (period === 'PM' && hour < 12) hour += 12;
  if (period === 'AM' && hour === 12) hour = 0;

  return `${hour.toString().padStart(2, '0')}:${minute}`;
}

/**
 * Splits a shop timing string (e.g. "9:00 AM – 10:00 PM" or "09:00 - 22:00") into 24-hour open and close times.
 */
export function parseShopTimingsRange(timingsStr?: string | null): { open: string; close: string } {
  if (!timingsStr || !timingsStr.trim()) {
    return { open: '', close: '' };
  }
  const parts = timingsStr.split(/[–-]/).map(s => s.trim());
  if (parts.length >= 2) {
    const open = parse12To24(parts[0]);
    const close = parse12To24(parts[1]);
    return { open, close };
  }
  return { open: '', close: '' };
}

/**
 * Formats 24-hour open and close times into a clean readable 12-hour format ("9:00 AM – 10:00 PM").
 */
export function formatShopTimings(open24: string, close24: string): string {
  if (!open24 || !close24) return '';
  const o = format24To12(open24);
  const c = format24To12(close24);
  if (!o || !c) return '';
  return `${o} – ${c}`;
}

/**
 * Parses a general shop timing string or extracts it from opening_hours JSON if needed.
 */
export function getDisplayTimings(biz?: { shop_timings?: string | null; opening_hours?: any }): string {
  if (biz?.shop_timings && biz.shop_timings.trim()) {
    return biz.shop_timings.trim();
  }
  if (biz?.opening_hours?.monday?.open && biz?.opening_hours?.monday?.close) {
    const o = format24To12(biz.opening_hours.monday.open);
    const c = format24To12(biz.opening_hours.monday.close);
    return `${o} – ${c}`;
  }
  return '9:00 AM – 10:00 PM';
}

/**
 * Converts a simple shop timings string or 24-hour open/close times into a WeeklyOperatingHours JSON structure.
 */
export function buildWeeklyHoursFromTimings(open = '09:00', close = '22:00') {
  const day = { isOpen: true, open, close };
  return {
    monday: { ...day },
    tuesday: { ...day },
    wednesday: { ...day },
    thursday: { ...day },
    friday: { ...day },
    saturday: { ...day },
    sunday: { ...day },
  };
}


