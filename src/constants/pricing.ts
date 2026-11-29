import { PriceLevel } from '@/types';

export interface PriceLevelOption {
  value: PriceLevel;
  label: string;
  description: string;
  symbol: string;
}

export const PRICE_LEVEL_OPTIONS: readonly PriceLevelOption[] = [
  {
    value: 'budget',
    label: 'Budget-friendly',
    description: 'Affordable pricing.',
    symbol: '₹',
  },
  {
    value: 'mid_range',
    label: 'Mid-range',
    description: 'Moderate pricing.',
    symbol: '₹₹',
  },
  {
    value: 'premium',
    label: 'Premium',
    description: 'Higher-end pricing.',
    symbol: '₹₹₹',
  },
  {
    value: 'luxury',
    label: 'Luxury',
    description: 'Exclusive, high-end experience.',
    symbol: '₹₹₹₹',
  },
] as const;
