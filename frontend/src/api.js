const BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:8000';

export async function searchCommunities(q, limit = 10) {
  const r = await fetch(`${BASE}/communities?q=${encodeURIComponent(q)}&limit=${limit}`);
  if (!r.ok) throw new Error('Search failed');
  return r.json();
}

export async function getCommunity(id) {
  const r = await fetch(`${BASE}/communities/${id}`);
  if (!r.ok) throw new Error('Not found');
  return r.json();
}

export async function getMapCommunities() {
  const r = await fetch(`${BASE}/map/communities`);
  if (!r.ok) throw new Error('Map data failed');
  return r.json();
}

export async function getCommunityIncidents(id, days = 90) {
  const r = await fetch(`${BASE}/communities/${id}/incidents?days=${days}`);
  if (!r.ok) throw new Error('Incidents failed');
  return r.json();
}

export async function getReviews(id) {
  const r = await fetch(`${BASE}/communities/${id}/reviews`);
  if (!r.ok) throw new Error('Reviews failed');
  return r.json();
}

export async function getNearbyCommunities(lat, lon, radius_m = 3000) {
  const r = await fetch(`${BASE}/communities/near?lat=${lat}&lon=${lon}&radius_m=${radius_m}`);
  if (!r.ok) throw new Error('Nearby search failed');
  return r.json();
}

export async function geocodeAddress(query) {
  const bbox = '-84.7,30.2,-84.1,30.7';
  const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&countrycodes=us&limit=1&format=json&bounded=1&viewbox=${bbox}`;
  const r = await fetch(url, {
    headers: { 'User-Agent': 'SafeNest-Tallahassee/1.0 (sainathek1999@gmail.com)' },
  });
  if (!r.ok) throw new Error('Geocode failed');
  const data = await r.json();
  return data[0] ?? null;
}

export async function postReview(id, payload) {
  const r = await fetch(`${BASE}/communities/${id}/reviews`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!r.ok) throw new Error('Submit failed');
  return r.json();
}
