import React from 'react';
import { ShopTimingsInput } from '@/components/shared/ShopTimingsInput';
import { buildWeeklyHoursFromTimings, parseShopTimingsRange } from '@/lib/utils/formatters';

interface Step3Props {
  formData: {
    shop_timings?: string;
    opening_hours?: any;
  };
  updateFormData: (fields: Partial<Step3Props['formData']>) => void;
  errors?: Record<string, string>;
}

export const Step3OperatingHours: React.FC<Step3Props> = ({
  formData,
  updateFormData,
  errors = {},
}) => {
  const currentTimings = formData.shop_timings || '';

  const handleTimingsChange = (val: string) => {
    const { open, close } = parseShopTimingsRange(val);
    updateFormData({
      shop_timings: val,
      opening_hours: open && close ? buildWeeklyHoursFromTimings(open, close) : undefined,
    });
  };

  return (
    <div className="space-y-6 animate-fade-in max-w-2xl">
      <div>
        <h3 className="text-base font-bold text-slate-900">Step 3: Shop Timings</h3>
        <p className="text-xs text-slate-500 mt-1">
          Set the mandatory opening and closing time for this business. This general timing applies to all operating days without complex day-wise schedules.
        </p>
      </div>

      <div className="p-5 bg-white border border-slate-200/90 rounded-2xl shadow-xs">
        <ShopTimingsInput
          value={currentTimings}
          onChange={handleTimingsChange}
          error={errors.shop_timings}
          required={true}
          label="Shop Operating Hours"
          helperText="Please select both Opening Time and Closing Time below."
        />
      </div>
    </div>
  );
};
