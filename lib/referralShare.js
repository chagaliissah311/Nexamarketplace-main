export function buildReferralCode(userId) {
  const source = String(userId || '').trim();
  const normalized = source.replace(/[^a-z0-9]/gi, '').slice(0, 8).toUpperCase();
  return normalized || 'REF';
}

export function buildReferralShareLink(baseUrl, code) {
  const safeBaseUrl = String(baseUrl || 'https://www.nexaafriqa.com').trim() || 'https://www.nexaafriqa.com';
  const url = new URL(safeBaseUrl);
  url.searchParams.set('ref', code || buildReferralCode(url.pathname));
  return url.toString();
}
