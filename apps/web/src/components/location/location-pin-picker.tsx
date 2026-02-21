import { useEffect } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, TileLayer, useMapEvents } from 'react-leaflet';

import 'leaflet/dist/leaflet.css';

delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: unknown })._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

interface PinPickerProps {
  lat: number;
  lng: number;
  onChange: (next: { lat: number; lng: number }) => void;
}

function PinUpdater({ lat, lng, onChange }: PinPickerProps) {
  useMapEvents({
    click(event) {
      onChange({
        lat: Number(event.latlng.lat.toFixed(6)),
        lng: Number(event.latlng.lng.toFixed(6)),
      });
    },
  });

  return <Marker position={[lat, lng]} />;
}

export function LocationPinPicker({ lat, lng, onChange }: PinPickerProps) {
  return (
    <div className="h-[280px] overflow-hidden rounded-md border border-border">
      <MapContainer center={[lat, lng]} zoom={13} scrollWheelZoom className="h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapRecentering lat={lat} lng={lng} />
        <PinUpdater lat={lat} lng={lng} onChange={onChange} />
      </MapContainer>
    </div>
  );
}

function MapRecentering({ lat, lng }: { lat: number; lng: number }) {
  const map = useMapEvents({});

  useEffect(() => {
    map.setView([lat, lng]);
  }, [lat, lng, map]);

  return null;
}
