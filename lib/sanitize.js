import DOMPurify from 'isomorphic-dompurify';

export function sanitizeText(value = '') {
  const cleaned = String(value)
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim();

  if (typeof DOMPurify?.sanitize === 'function') {
    return DOMPurify.sanitize(cleaned, { ALLOWED_TAGS: [] });
  }

  return cleaned
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
