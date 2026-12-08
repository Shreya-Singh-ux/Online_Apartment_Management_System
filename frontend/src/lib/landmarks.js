// Verified Kolkata Metro stations (coordinates from Wikipedia / official metro sources)
export const KOLKATA_TRANSIT = [
  { name: "Salt Lake Sector V Metro", lat: 22.58131, lng: 88.42982, line: "Green Line" },
  { name: "Karunamoyee Metro", lat: 22.58638, lng: 88.42153, line: "Green Line" },
  { name: "Central Park Metro", lat: 22.59035, lng: 88.41559, line: "Green Line" },
  { name: "City Centre Metro", lat: 22.58706, lng: 88.40782, line: "Green Line" },
  { name: "Bengal Chemical Metro", lat: 22.58006, lng: 88.40129, line: "Green Line" },
  { name: "Salt Lake Stadium Metro", lat: 22.57311, lng: 88.40308, line: "Green Line" },
  { name: "Park Street Metro", lat: 22.55445, lng: 88.34985, line: "Blue Line" },
  { name: "Netaji Bhavan Metro", lat: 22.53298, lng: 88.34572, line: "Blue Line" },
  { name: "Tollygunge (Uttam Kumar) Metro", lat: 22.49445, lng: 88.34515, line: "Blue Line" },
  { name: "Dum Dum Metro", lat: 22.62103, lng: 88.39282, line: "Blue Line" },
  { name: "Howrah Metro", lat: 22.58336, lng: 88.34034, line: "Green Line" },
];

export function distanceKm(lat1, lon1, lat2, lon2) {
  const r = (d) => (d * Math.PI) / 180;
  const a = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lon2 - lon1) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}

export function nearestLandmarks(lat, lng, limit = 3) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return [];
  return KOLKATA_TRANSIT
    .map((t) => ({ ...t, distanceKm: Number(distanceKm(lat, lng, t.lat, t.lng).toFixed(1)) }))
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, limit);
}
