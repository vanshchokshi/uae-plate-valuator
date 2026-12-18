import { API_BASE_URL } from './config';

async function parseJsonSafe(response) {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

export async function evaluatePlateAPI({ emirate, code, number, checkLive = false, signal }) {
  const response = await fetch(`${API_BASE_URL}/v1/evaluate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      emirate,
      code,
      number,
      check_live: checkLive,
    }),
    signal,
  });

  const json = await parseJsonSafe(response);
  if (!response.ok) {
    throw new Error(json.detail || json.error || 'Failed to calculate valuation.');
  }
  return json;
}

export async function fetchCompsAPI({
  emirate,
  digitCount = null,
  search = '',
  verifiedOnly = false,
  limit = 50,
  signal,
}) {
  const params = new URLSearchParams();
  if (emirate) params.set('emirate', emirate.toLowerCase());
  if (digitCount) params.set('digit_count', String(digitCount));
  if (search && search.trim()) params.set('search', search.trim());
  if (verifiedOnly) params.set('verified_only', 'true');
  params.set('limit', String(limit));

  const response = await fetch(`${API_BASE_URL}/v1/comps?${params.toString()}`, { signal });
  const json = await parseJsonSafe(response);
  if (!response.ok) {
    throw new Error(json.detail || 'Failed to fetch market comps.');
  }
  return json;
}

export async function fetchHealthAPI({ signal } = {}) {
  const response = await fetch(`${API_BASE_URL}/health`, { signal });
  if (!response.ok) {
    throw new Error('Backend health check failed.');
  }
  return await parseJsonSafe(response);
}
