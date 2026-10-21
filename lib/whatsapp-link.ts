export function sanitizeWhatsAppNumber(input?: string | null): string {
  if (!input) return '';

  const digits = String(input)
    .replace(/\s+/g, '')
    .replace(/[^\d+]/g, '')
    .replace(/^00/, '')
    .replace(/^\+/, '');

  if (!digits) return '';

  if (/^0[17]\d{8}$/.test(digits)) return `254${digits.slice(1)}`;
  if (/^\+?254[17]\d{8}$/.test(digits)) return digits.replace(/^\+/, '');
  if (/^\d{9,15}$/.test(digits)) return digits;

  return '';
}

export function buildWhatsAppLink(phoneNumber?: string | null, message?: string): string {
  const sanitized = sanitizeWhatsAppNumber(phoneNumber);
  if (!sanitized) {
    throw new Error('A valid WhatsApp phone number is required');
  }

  const text = encodeURIComponent((message || '').trim() || 'Hello, I would like to connect.');
  return `https://wa.me/${sanitized}?text=${text}`;
}
