import React, { useState } from 'react';
import { MapPin, ExternalLink, Compass, CheckCircle2, AlertCircle } from 'lucide-react';
import { LocationPickerMap } from '@/components/map/LocationPickerMap';
import { Button } from '@/components/shared/Button';
import { SearchableLocalityCombobox } from '@/components/shared/SearchableLocalityCombobox';
import { isValidGoogleMapsUrl, extractCoordinatesFromMapsUrl } from '@/lib/utils/maps';

interface Step2Props {
  formData: {
    address: string;
    locality: string;
    google_maps_url: string;
    latitude: number;
    longitude: number;
  };
  updateFormData: (fields: Partial<Step2Props['formData']>) => void;
  errors: Record<string, string>;
}

export const Step2Location: React.FC<Step2Props> = ({
  formData,
  updateFormData,
  errors,
}) => {
  const [extractError, setExtractError] = useState<string | null>(null);
  const [extractSuccess, setExtractSuccess] = useState<string | null>(null);

  // Coordinates extraction helper
  const handleExtractCoordinates = () => {
    setExtractError(null);
    setExtractSuccess(null);
    const url = formData.google_maps_url.trim();
    if (!url) {
      setExtractError('Please enter a Google Maps share link first.');
      return;
    }

    if (!isValidGoogleMapsUrl(url)) {
      setExtractError('Please enter a valid Google Maps URL (e.g. maps.app.goo.gl or google.com/maps).');
      return;
    }

    const coords = extractCoordinatesFromMapsUrl(url);
    if (coords) {
      updateFormData({ latitude: coords.latitude, longitude: coords.longitude });
      setExtractSuccess(`Coordinates extracted: ${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`);
      return;
    }

    setExtractError('Could not auto-extract coordinates from this short link. The pin on the map below is centered on Coimbatore; you can drag it to pinpoint the exact location.');
  };

  // Center on Coimbatore locality helper
  const handleLocalityPreset = (loc: string) => {
    updateFormData({ locality: loc });
    const localityCoords: Record<string, [number, number]> = {
      'RS Puram': [11.0094, 76.9485],
      'Gandhipuram': [11.0183, 76.9688],
      'Peelamedu': [11.0289, 77.0028],
      'Race Course': [11.0025, 76.9740],
      'Saibaba Colony': [11.0315, 76.9490],
      'Ramanathapuram': [10.9930, 76.9850],
      'Saravanampatti': [11.0790, 76.9990],
      'Town Hall': [10.9980, 76.9600],
    };
    if (localityCoords[loc]) {
      updateFormData({
        locality: loc,
        latitude: localityCoords[loc][0],
        longitude: localityCoords[loc][1],
      });
    }
  };

  return (
    <div className="space-y-6 animate-fade-in max-w-3xl">
      <div>
        <h3 className="text-base font-bold text-slate-900">Step 2: Location & Map Verification</h3>
        <p className="text-xs text-slate-500 mt-1">
          Provide the required Google Maps share link and Coimbatore locality.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Locality (required, searchable & customizable) */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Locality (Coimbatore) <span className="text-rose-500">*</span>
          </label>
          <SearchableLocalityCombobox
            value={formData.locality}
            onChange={handleLocalityPreset}
            error={errors.locality}
          />
        </div>

        {/* Google Maps Link (Required) */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Google Maps Link <span className="text-rose-500">*</span>
          </label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={formData.google_maps_url}
              onChange={(e) => {
                updateFormData({ google_maps_url: e.target.value });
                setExtractError(null);
                setExtractSuccess(null);
              }}
              placeholder="https://maps.app.goo.gl/..."
              className={`w-full text-sm bg-white border rounded-xl px-3.5 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/10 transition-all placeholder:text-slate-400 ${
                errors.google_maps_url ? 'border-rose-400' : 'border-slate-200/90 focus:border-teal-500'
              }`}
            />
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={handleExtractCoordinates}
              className="shrink-0"
            >
              Extract
            </Button>
          </div>
          {errors.google_maps_url && (
            <p className="text-xs text-rose-500 mt-1 font-medium">{errors.google_maps_url}</p>
          )}
          {extractError && (
            <p className="text-[11px] text-amber-600 mt-1 font-medium flex items-center gap-1">
              <AlertCircle className="w-3 h-3 shrink-0" />
              <span>{extractError}</span>
            </p>
          )}
          {extractSuccess && (
            <p className="text-[11px] text-emerald-600 mt-1 font-medium flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3 shrink-0" />
              <span>{extractSuccess}</span>
            </p>
          )}
        </div>
      </div>

      {/* Complete Address */}
      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1">
          Complete Address
        </label>
        <textarea
          value={formData.address}
          onChange={(e) => updateFormData({ address: e.target.value })}
          rows={2}
          placeholder="Door number, building, street, landmark (leave empty if not available)"
          className="w-full text-sm bg-white border border-slate-200/90 rounded-xl px-3.5 py-2.5 text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/10 transition-all placeholder:text-slate-400"
        />
        {errors.address && (
          <p className="text-xs text-rose-500 mt-1 font-medium">{errors.address}</p>
        )}
      </div>

      {/* Lat/Long Input Display */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Latitude
          </label>
          <input
            type="number"
            step="0.000001"
            value={formData.latitude}
            onChange={(e) => updateFormData({ latitude: parseFloat(e.target.value) || 0 })}
            className="w-full text-sm bg-white border border-slate-200/90 rounded-xl px-3.5 py-2 text-slate-900 focus:outline-none focus:border-teal-500"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Longitude
          </label>
          <input
            type="number"
            step="0.000001"
            value={formData.longitude}
            onChange={(e) => updateFormData({ longitude: parseFloat(e.target.value) || 0 })}
            className="w-full text-sm bg-white border border-slate-200/90 rounded-xl px-3.5 py-2 text-slate-900 focus:outline-none focus:border-teal-500"
          />
        </div>
      </div>

      {/* Leaflet + OpenStreetMap Interactive Verification */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-700 flex items-center gap-1.5">
            <Compass className="w-4 h-4 text-teal-600" />
            Interactive Map Verification (Leaflet + OpenStreetMap)
          </span>
          <span className="text-[11px] text-slate-400">
            Pin: {formData.latitude.toFixed(4)}, {formData.longitude.toFixed(4)}
          </span>
        </div>

        <LocationPickerMap
          latitude={formData.latitude}
          longitude={formData.longitude}
          onLocationChange={(lat, lng) => updateFormData({ latitude: lat, longitude: lng })}
          interactive={true}
          height="300px"
        />
      </div>
    </div>
  );
};
