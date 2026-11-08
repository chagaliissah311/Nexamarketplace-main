export function buildEventPurchaseUrl({ title, slug } = {}) {
  const normalizedTitle = String(title || '').trim();
  const normalizedSlug = slug ? String(slug).trim() : '';

  const term = normalizedTitle || normalizedSlug;
  if (!term) {
    return '/search?type=IN_PERSON_SESSION';
  }

  return `/search?type=IN_PERSON_SESSION&search=${encodeURIComponent(term)}`;
}

export function buildEventCheckoutUrl({ slug, ticketTierId, search = '' } = {}) {
  const normalizedSlug = String(slug || '').trim();
  const normalizedTierId = String(ticketTierId || '').trim();
  if (!normalizedSlug || !normalizedTierId) {
    throw new Error('An event slug and selected ticket tier are required for checkout');
  }

  const params = new URLSearchParams(search);
  params.delete('ref');
  params.set('tier', normalizedTierId);
  return `/events/${encodeURIComponent(normalizedSlug)}/checkout?${params.toString()}`;
}

export function readEventCheckoutSelection(search = '') {
  const params = new URLSearchParams(search);
  const rawQuantity = params.get('quantity');
  const parsedQuantity = rawQuantity === null ? 1 : Number(rawQuantity);

  return {
    tierId: params.get('tier') || '',
    quantity: Number.isInteger(parsedQuantity) && parsedQuantity > 0 ? parsedQuantity : 0,
  };
}

export function buildEventCheckoutQuery(search = '', { tierId, quantity } = {}) {
  const params = new URLSearchParams(search);
  if (tierId) params.set('tier', tierId);
  else params.delete('tier');
  params.set('quantity', String(quantity));
  return `?${params.toString()}`;
}
