export function sanitizeWhatsAppNumber(input?: string | null): string {
  if (!input) return '';

  const digits = String(input)
    .replace(/\s+/g, '')
    .replace(/[^\d+]/g, '')
    .replace(/^00/, '')
    .replace(/^\+/, '');

  if (!digits) return '';

  if (/^\d{9,15}$/.test(digits)) {
    return digits.startsWith('0') ? digits.replace(/^0+/, '') : digits;
  }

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
