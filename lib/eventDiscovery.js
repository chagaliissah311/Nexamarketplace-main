export function buildCampaignTrackingUrl(url, source = 'organic', medium = 'event-page', campaign = 'general') {
  try {
    const target = new URL(url, 'https://www.nexaafriqa.com');
    target.searchParams.set('utm_source', String(source || 'organic'));
    target.searchParams.set('utm_medium', String(medium || 'event-page'));
    target.searchParams.set('utm_campaign', String(campaign || 'general'));
    return target.toString();
  } catch {
    const safeUrl = String(url || 'https://www.nexaafriqa.com/events');
    return `${safeUrl}${safeUrl.includes('?') ? '&' : '?'}utm_source=${encodeURIComponent(source || 'organic')}&utm_medium=${encodeURIComponent(medium || 'event-page')}&utm_campaign=${encodeURIComponent(campaign || 'general')}`;
  }
}

export function normalizeEventFilters(filters = {}) {
  const search = String(filters.search || '').trim();
  const location = String(filters.location || '').trim();
  const category = String(filters.category || '').trim();
  const dateRange = String(filters.dateRange || '').trim();
  const priceMax = Number(filters.priceMax ?? 0);

  return {
    search: search.toLowerCase(),
    location: location || undefined,
    category: category || undefined,
    dateRange: dateRange || undefined,
    priceMax: Number.isFinite(priceMax) && priceMax > 0 ? priceMax : undefined,
  };
}

export function eventMatchesFilters(event, filters = {}, now = new Date()) {
  const normalized = normalizeEventFilters(filters);
  const haystack = [event?.title, event?.venue, event?.description, event?.organizerName, event?.store?.name, event?.organizer?.name, ...(Array.isArray(event?.performers) ? event.performers : [])]
    .filter(Boolean).join(' ').toLowerCase();
  const searchTerms = normalized.search.split(/\s+/).filter(Boolean);
  const prices = (event?.ticketTiers || []).map((tier) => Number(tier.price)).filter(Number.isFinite);
  const lowestPrice = prices.length ? Math.min(...prices) : 0;
  if (searchTerms.length && !searchTerms.every((term) => haystack.includes(term))) return false;
  if (normalized.location && !String(event?.venue || '').toLowerCase().includes(normalized.location.toLowerCase())) return false;
  if (normalized.category && normalized.category !== 'ALL' && String(event?.category || event?.product?.category || '').toUpperCase() !== normalized.category.toUpperCase()) return false;
  if (normalized.priceMax !== undefined && lowestPrice > normalized.priceMax) return false;
  if (Number.isFinite(Number(filters.userLat)) && Number.isFinite(Number(filters.userLng)) && event?.latitude != null && event?.longitude != null) {
    const radians = (degrees) => degrees * Math.PI / 180;
    const lat1 = radians(Number(filters.userLat));
    const lat2 = radians(Number(event.latitude));
    const deltaLat = lat2 - lat1;
    const deltaLng = radians(Number(event.longitude) - Number(filters.userLng));
    const distance = 6371 * 2 * Math.atan2(Math.sqrt(Math.sin(deltaLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLng / 2) ** 2), Math.sqrt(1 - (Math.sin(deltaLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLng / 2) ** 2)));
    if (distance > Number(filters.maxDistanceKm || 50)) return false;
  }
  const startsAt = new Date(event?.startsAt);
  if (Number.isNaN(startsAt.getTime())) return normalized.dateRange === undefined;
  if (normalized.dateRange === 'today') return startsAt.toDateString() === now.toDateString();
  if (normalized.dateRange === 'this-weekend') {
    const weekendStart = new Date(now);
    weekendStart.setDate(now.getDate() + ((6 - now.getDay() + 7) % 7));
    weekendStart.setHours(0, 0, 0, 0);
    const weekendEnd = new Date(weekendStart);
    weekendEnd.setDate(weekendStart.getDate() + 2);
    return startsAt >= weekendStart && startsAt < weekendEnd;
  }
  return true;
}
