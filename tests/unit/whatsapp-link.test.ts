import { describe, expect, it } from 'vitest';
import { buildWhatsAppLink, sanitizeWhatsAppNumber } from '@/lib/whatsapp-link';

describe('whatsapp-link helpers', () => {
  it('sanitizes phone numbers and preserves E.164 format', () => {
    expect(sanitizeWhatsAppNumber('+254 712 345 678')).toBe('254712345678');
    expect(sanitizeWhatsAppNumber('(254) 712-345-678')).toBe('254712345678');
    expect(sanitizeWhatsAppNumber('0719802774')).toBe('254719802774');
    expect(sanitizeWhatsAppNumber('0112345678')).toBe('254112345678');
    expect(sanitizeWhatsAppNumber('abc')).toBe('');
  });

  it('builds a wa.me URL with encoded message text', () => {
    const url = buildWhatsAppLink('+254712345678', 'Hello landlord, I would like to view the 2-bedroom unit.');

    expect(url).toContain('https://wa.me/254712345678');
    expect(url).toContain('text=');
    expect(url).toContain('Hello%20landlord');
  });
});
