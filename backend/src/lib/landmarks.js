export const LANDMARK_CATEGORIES = ["metro", "hospital", "market", "hub"];

export const LANDMARKS = [
  // Metro stations
  { name: "Salt Lake Sector V Metro", category: "metro", detail: "Green Line", lat: 22.58131, lng: 88.42982 },
  { name: "Karunamoyee Metro", category: "metro", detail: "Green Line", lat: 22.58638, lng: 88.42153 },
  { name: "Central Park Metro", category: "metro", detail: "Green Line", lat: 22.59035, lng: 88.41559 },
  { name: "City Centre Metro", category: "metro", detail: "Green Line", lat: 22.58706, lng: 88.40782 },
  { name: "Bengal Chemical Metro", category: "metro", detail: "Green Line", lat: 22.58006, lng: 88.40129 },
  { name: "Salt Lake Stadium Metro", category: "metro", detail: "Green Line", lat: 22.57311, lng: 88.40308 },
  { name: "Park Street Metro", category: "metro", detail: "Blue Line", lat: 22.55445, lng: 88.34985 },
  { name: "Netaji Bhavan Metro", category: "metro", detail: "Blue Line", lat: 22.53298, lng: 88.34572 },
  { name: "Tollygunge (Uttam Kumar) Metro", category: "metro", detail: "Blue Line", lat: 22.49445, lng: 88.34515 },
  { name: "Dum Dum Metro", category: "metro", detail: "Blue Line", lat: 22.62103, lng: 88.39282 },
  { name: "Howrah Metro", category: "metro", detail: "Green Line", lat: 22.58336, lng: 88.34034 },

  // Hospitals
  { name: "AMRI / Manipal Hospital Salt Lake", category: "hospital", detail: "Multi-specialty", lat: 22.567, lng: 88.4111 },
  { name: "Apollo Multispeciality Hospital", category: "hospital", detail: "EM Bypass", lat: 22.5748, lng: 88.4016 },
  { name: "Belle Vue Clinic", category: "hospital", detail: "Minto Park", lat: 22.5425, lng: 88.3549 },
  { name: "SSKM Hospital (IPGMER)", category: "hospital", detail: "Bhowanipore", lat: 22.5399, lng: 88.3424 },
  { name: "Ruby General Hospital", category: "hospital", detail: "Kasba / EM Bypass", lat: 22.5134, lng: 88.403 },
  { name: "CMRI Hospital", category: "hospital", detail: "Alipore", lat: 22.536, lng: 88.337 },
  { name: "ILS Hospital", category: "hospital", detail: "Dum Dum", lat: 22.6185, lng: 88.4062 },

  // Markets & Malls
  { name: "City Centre 1", category: "market", detail: "Mall & Retail", lat: 22.5882, lng: 88.4084 },
  { name: "Karunamoyee Market", category: "market", detail: "Local Market", lat: 22.5831, lng: 88.4211 },
  { name: "Acropolis Mall", category: "market", detail: "Mall & Grocery", lat: 22.5165, lng: 88.4005 },
  { name: "South City Mall", category: "market", detail: "Mall & Retail", lat: 22.5014, lng: 88.3616 },
  { name: "Gariahat Market", category: "market", detail: "Market Hub", lat: 22.5174, lng: 88.367 },
  { name: "New Market", category: "market", detail: "Central Market", lat: 22.5603, lng: 88.3531 },

  // IT Hubs & Universities
  { name: "Technopolis IT Park", category: "hub", detail: "Sector V IT Hub", lat: 22.58, lng: 88.4382 },
  { name: "Jadavpur University", category: "hub", detail: "University Campus", lat: 22.4996, lng: 88.3713 },
];

export function distanceKm(lat1, lon1, lat2, lon2) {
  const r = (d) => (d * Math.PI) / 180;
  const a = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lon2 - lon1) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}

export function nearestByCategory(lat, lng) {
  const out = {};
  for (const cat of LANDMARK_CATEGORIES) {
    let best = null;
    for (const lm of LANDMARKS) {
      if (lm.category !== cat) continue;
      const d = Number(distanceKm(lat, lng, lm.lat, lm.lng).toFixed(1));
      if (!best || d < best.distanceKm) {
        best = {
          ...lm,
          distanceKm: d,
          walkMins: Math.max(2, Math.round((d / 4.5) * 60)),
          driveMins: Math.max(2, Math.round((d / 22) * 60)),
        };
      }
    }
    out[cat] = best;
  }
  return out;
}
