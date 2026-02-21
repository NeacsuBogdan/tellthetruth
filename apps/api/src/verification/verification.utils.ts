export const haversineDistanceMeters = (
  start: { lat: number; lng: number },
  end: { lat: number; lng: number },
): number => {
  const toRadians = (value: number) => (value * Math.PI) / 180;

  const earthRadiusMeters = 6371000;
  const dLat = toRadians(end.lat - start.lat);
  const dLng = toRadians(end.lng - start.lng);
  const lat1 = toRadians(start.lat);
  const lat2 = toRadians(end.lat);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.sin(dLng / 2) * Math.sin(dLng / 2) * Math.cos(lat1) * Math.cos(lat2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return earthRadiusMeters * c;
};

export const generatePinCode = (): string => {
  const value = Math.floor(100000 + Math.random() * 900000);
  return String(value);
};
