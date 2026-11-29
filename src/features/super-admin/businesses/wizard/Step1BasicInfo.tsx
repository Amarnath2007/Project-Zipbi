import React from 'react';
import { PriceLevel } from '@/types';
import { PRICE_LEVEL_OPTIONS } from '@/lib/utils/formatters';

interface Step1Props {
  formData: {
    name: string;
    category: string;
    description: string;
    phone: string;
    price_level?: PriceLevel | null;
  };
  updateFormData: (fields: Partial<Step1Props['formData']>) => void;
  errors: Record<string, string>;
}

export const Step1BasicInfo: React.FC<Step1Props> = ({
  formData,
  updateFormData,
  errors,
}) => {
  const categories = [
    'Cafe',
    'Bakery',
    'Coffee Roastery',
    'Bistro',
    'Dessert Parlour',
    'Chai & Snacks',
    'Pizzeria & Cafe',
    'Artisanal Kitchen',
  ];

  return (
    <div className="space-y-6 animate-fade-in max-w-2xl">
      <div>
        <h3 className="text-base font-bold text-slate-900">Step 1: Basic Information</h3>
        <p className="text-xs text-slate-500 mt-1">
          Enter general details and categorization for the business listing.
        </p>
      </div>

      <div className="space-y-4">
        {/* Business Name */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Business Name <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            value={formData.name}
            onChange={(e) => updateFormData({ name: e.target.value })}
            placeholder="e.g. Cafe Aroma"
            className="w-full text-sm bg-white border border-slate-200/90 rounded-xl px-3.5 py-2.5 text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/10 transition-all placeholder:text-slate-400"
          />
          {errors.name && (
            <p className="text-xs text-rose-500 mt-1 font-medium">{errors.name}</p>
          )}
        </div>

        {/* Business Category */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Business Category <span className="text-rose-500">*</span>
          </label>
          <select
            value={formData.category}
            onChange={(e) => updateFormData({ category: e.target.value })}
            className="w-full text-sm bg-white border border-slate-200/90 rounded-xl px-3.5 py-2.5 text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/10 transition-all"
          >
            <option value="">Select a category</option>
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          {errors.category && (
            <p className="text-xs text-rose-500 mt-1 font-medium">{errors.category}</p>
          )}
        </div>

        {/* Description */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Description
          </label>
          <textarea
            value={formData.description}
            onChange={(e) => updateFormData({ description: e.target.value })}
            rows={3}
            placeholder="Describe the atmosphere, specialty brews, vibe, and dining experience..."
            className="w-full text-sm bg-white border border-slate-200/90 rounded-xl px-3.5 py-2.5 text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/10 transition-all placeholder:text-slate-400"
          />
        </div>

        {/* Contact Number */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Contact Number
          </label>
          <input
            type="text"
            value={formData.phone}
            onChange={(e) => updateFormData({ phone: e.target.value })}
            placeholder="e.g. +91 98421 23456"
            className="w-full text-sm bg-white border border-slate-200/90 rounded-xl px-3.5 py-2.5 text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/10 transition-all placeholder:text-slate-400"
          />
        </div>

        {/* Price Category */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="block text-xs font-semibold text-slate-700">
              Price Category
            </label>
            {formData.price_level && (
              <button
                type="button"
                onClick={() => updateFormData({ price_level: null })}
                className="text-[11px] text-teal-600 hover:text-teal-700 font-medium"
              >
                Clear selection
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {PRICE_LEVEL_OPTIONS.map((opt) => {
              const isSelected = formData.price_level === opt.value;
              return (
                <button
                  type="button"
                  key={opt.value}
                  onClick={() => updateFormData({ price_level: isSelected ? null : opt.value })}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    isSelected
                      ? 'border-teal-600 bg-teal-50/70 shadow-xs ring-1 ring-teal-500/20'
                      : 'border-slate-200/90 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className={`text-xs font-bold ${isSelected ? 'text-teal-800' : 'text-slate-800'}`}>
                      {opt.label}
                    </span>
                    {isSelected && (
                      <span className="w-2 h-2 rounded-full bg-teal-600" />
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                    {opt.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
