import React, { useEffect } from 'react';
import { MapContainer, TileLayer, Marker, useMapEvents, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Custom clean pin icon using Leaflet DivIcon
const customPinIcon = L.divIcon({
  className: 'custom-leaflet-pin',
  html: `
    <div style="
      background-color: #0d9488;
      width: 32px;
      height: 32px;
      border-radius: 50% 50% 50% 0;
      transform: rotate(-45deg);
      border: 3px solid #ffffff;
      box-shadow: 0 4px 6px -1px rgba(0,0,0,0.25);
      display: flex;
      align-items: center;
      justify-content: center;
    ">
      <div style="
        width: 10px;
        height: 10px;
        background-color: #ffffff;
        border-radius: 50%;
        transform: rotate(45deg);
      "></div>
    </div>
  `,
  iconSize: [32, 32],
  iconAnchor: [16, 32],
  popupAnchor: [0, -32],
});

interface LocationPickerMapProps {
  latitude: number;
  longitude: number;
  onLocationChange?: (lat: number, lng: number) => void;
  interactive?: boolean;
  height?: string;
  zoom?: number;
}

// Controller to pan map when coordinates change externally
function MapRecenter({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  useEffect(() => {
    if (!isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0) {
      map.setView([lat, lng], map.getZoom());
    }
  }, [lat, lng, map]);
  return null;
}

// Map click handler for picking location
function LocationMarker({ 
  position, 
  onLocationChange, 
  interactive 
}: { 
  position: [number, number]; 
  onLocationChange?: (lat: number, lng: number) => void; 
  interactive: boolean;
}) {
  useMapEvents({
    click(e) {
      if (interactive && onLocationChange) {
        onLocationChange(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
      }
    },
  });

  return (
    <Marker
      position={position}
      icon={customPinIcon}
      draggable={interactive}
      eventHandlers={
        interactive && onLocationChange
          ? {
              dragend(e) {
                const marker = e.target;
                const position = marker.getLatLng();
                onLocationChange(Number(position.lat.toFixed(6)), Number(position.lng.toFixed(6)));
              },
            }
          : undefined
      }
    />
  );
}

export const LocationPickerMap: React.FC<LocationPickerMapProps> = ({
  latitude = 11.0168,
  longitude = 76.9558,
  onLocationChange,
  interactive = true,
  height = '320px',
  zoom = 14,
}) => {
  const validLat = isNaN(latitude) || latitude === 0 ? 11.0168 : latitude;
  const validLng = isNaN(longitude) || longitude === 0 ? 76.9558 : longitude;
  const position: [number, number] = [validLat, validLng];

  return (
    <div 
      className="relative rounded-2xl overflow-hidden border border-slate-200/90 shadow-xs z-0"
      style={{ height }}
    >
      <MapContainer
        center={position}
        zoom={zoom}
        scrollWheelZoom={interactive}
        style={{ height: '100%', width: '100%', zIndex: 0 }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapRecenter lat={validLat} lng={validLng} />
        <LocationMarker
          position={position}
          onLocationChange={onLocationChange}
          interactive={interactive}
        />
      </MapContainer>

      {interactive && (
        <div className="absolute bottom-2.5 right-2.5 z-10 bg-white/90 backdrop-blur-xs px-3 py-1.5 rounded-lg border border-slate-200/80 shadow-xs text-[11px] text-slate-600 font-medium">
          Click map or drag pin to adjust coordinates
        </div>
      )}
    </div>
  );
};
