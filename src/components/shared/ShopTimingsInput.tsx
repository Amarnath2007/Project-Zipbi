import React, { useState, useEffect } from 'react';
import { Clock, AlertCircle, CheckCircle2 } from 'lucide-react';
import { formatShopTimings, parseShopTimingsRange, format24To12 } from '@/lib/utils/formatters';

interface ShopTimingsInputProps {
  value: string;
  onChange: (value: string) => void;
  error?: string;
  required?: boolean;
  label?: string;
  helperText?: string;
}

export const ShopTimingsInput: React.FC<ShopTimingsInputProps> = ({
  value,
  onChange,
  error,
  required = true,
  label = 'Shop Timings',
  helperText = 'Select the daily opening and closing time for this business.',
}) => {
  // Parse incoming value (e.g., "9:00 AM – 10:00 PM") into 24-hour components
  const parsed = parseShopTimingsRange(value);
  const [openTime, setOpenTime] = useState<string>(parsed.open || '');
  const [closeTime, setCloseTime] = useState<string>(parsed.close || '');
  const [isTouched, setIsTouched] = useState<boolean>(false);

  // Sync if value changes externally (e.g., when editing existing business)
  useEffect(() => {
    const p = parseShopTimingsRange(value);
    if (p.open) setOpenTime((prev) => (p.open !== prev ? p.open : prev));
    if (p.close) setCloseTime((prev) => (p.close !== prev ? p.close : prev));
  }, [value]);

  const handleOpenChange = (newOpen: string) => {
    setIsTouched(true);
    setOpenTime(newOpen);
    if (newOpen && closeTime) {
      onChange(formatShopTimings(newOpen, closeTime));
    } else {
      onChange('');
    }
  };

  const handleCloseChange = (newClose: string) => {
    setIsTouched(true);
    setCloseTime(newClose);
    if (openTime && newClose) {
      onChange(formatShopTimings(openTime, newClose));
    } else {
      onChange('');
    }
  };

  const formattedDisplay = openTime && closeTime ? formatShopTimings(openTime, closeTime) : '';

  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-center justify-between">
          <label className="block text-xs font-bold text-slate-800">
            {label} {required && <span className="text-rose-500">*</span>}
          </label>
          {formattedDisplay && (
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-800 bg-teal-50 border border-teal-200/90 px-3 py-1 rounded-full shadow-2xs">
              <Clock className="w-3.5 h-3.5 text-teal-600 shrink-0" />
              <span>{formattedDisplay}</span>
            </span>
          )}
        </div>
        {helperText && (
          <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
            {helperText}
          </p>
        )}
      </div>

      {/* Two Mandatory Time Fields: Opening Time & Closing Time */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Field 1: Opening Time */}
        <div className="bg-slate-50/70 border border-slate-200/90 rounded-2xl p-4 transition-colors focus-within:border-teal-500 focus-within:bg-white shadow-2xs">
          <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
            <span>Opening Time <span className="text-rose-500">*</span></span>
            {openTime && (
              <span className="text-[11px] font-semibold text-teal-700">
                {format24To12(openTime)}
              </span>
            )}
          </label>
          <div className="relative mt-1.5">
            <input
              type="time"
              value={openTime}
              onChange={(e) => handleOpenChange(e.target.value)}
              required={required}
              className="w-full text-sm font-semibold bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-800 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/10 shadow-2xs cursor-pointer"
            />
          </div>
          <p className="text-[10px] text-slate-400 mt-1.5">
            Select the time the café opens for customers.
          </p>
          {isTouched && !openTime && (
            <p className="text-[11px] text-rose-500 font-semibold mt-1 flex items-center gap-1">
              <AlertCircle className="w-3 h-3 shrink-0" /> Opening time is required
            </p>
          )}
        </div>

        {/* Field 2: Closing Time */}
        <div className="bg-slate-50/70 border border-slate-200/90 rounded-2xl p-4 transition-colors focus-within:border-teal-500 focus-within:bg-white shadow-2xs">
          <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
            <span>Closing Time <span className="text-rose-500">*</span></span>
            {closeTime && (
              <span className="text-[11px] font-semibold text-teal-700">
                {format24To12(closeTime)}
              </span>
            )}
          </label>
          <div className="relative mt-1.5">
            <input
              type="time"
              value={closeTime}
              onChange={(e) => handleCloseChange(e.target.value)}
              required={required}
              className="w-full text-sm font-semibold bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-800 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/10 shadow-2xs cursor-pointer"
            />
          </div>
          <p className="text-[10px] text-slate-400 mt-1.5">
            Select the time the café closes for the day.
          </p>
          {isTouched && !closeTime && (
            <p className="text-[11px] text-rose-500 font-semibold mt-1 flex items-center gap-1">
              <AlertCircle className="w-3 h-3 shrink-0" /> Closing time is required
            </p>
          )}
        </div>
      </div>

      {/* Selected Timings 12-Hour Preview Banner */}
      <div className={`p-4 rounded-xl border transition-all flex items-center justify-between ${
        formattedDisplay 
          ? 'bg-teal-50/60 border-teal-200/90' 
          : 'bg-slate-50 border-slate-200/80'
      }`}>
        <div className="flex items-center gap-2.5">
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
            formattedDisplay ? 'bg-teal-100 text-teal-700' : 'bg-slate-200 text-slate-500'
          }`}>
            <Clock className="w-4 h-4" />
          </div>
          <div>
            <span className="text-xs font-bold text-slate-800 block">
              Display Schedule (12-Hour Format)
            </span>
            <span className="text-[11px] text-slate-500">
              {formattedDisplay ? 'Visible on your listing and directory cards' : 'Please select both opening and closing times'}
            </span>
          </div>
        </div>

        {formattedDisplay ? (
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-teal-800 bg-white px-3 py-1.5 rounded-lg border border-teal-200 shadow-2xs">
            <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
            <span>{formattedDisplay}</span>
          </div>
        ) : (
          <span className="text-xs text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg font-medium">
            Incomplete
          </span>
        )}
      </div>

      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2 text-rose-700 text-xs">
          <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
          <span className="font-semibold">{error}</span>
        </div>
      )}
    </div>
  );
};
