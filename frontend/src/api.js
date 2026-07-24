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

export async function postReview(id, payload) {
  const r = await fetch(`${BASE}/communities/${id}/reviews`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!r.ok) throw new Error('Submit failed');
  return r.json();
}
