export function buildEventPurchaseUrl({ title, slug } = {}) {
  const normalizedTitle = String(title || '').trim();
  const normalizedSlug = slug ? String(slug).trim() : '';

  const term = normalizedTitle || normalizedSlug;
  if (!term) {
    return '/search?type=IN_PERSON_SESSION';
  }

  return `/search?type=IN_PERSON_SESSION&search=${encodeURIComponent(term)}`;
}
