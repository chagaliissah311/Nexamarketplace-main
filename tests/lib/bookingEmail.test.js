import { afterEach, describe, expect, it, vi } from 'vitest';
import { getAdminNotificationEmails, getBookingEmailFrom, parseEmailList, sendBookingEmail } from '@/modules/notifications';

const originalEnv = { ...process.env };

afterEach(() => {
  process.env = { ...originalEnv };
  vi.restoreAllMocks();
});

describe('booking email configuration', () => {
  it('parses comma-separated and JSON admin email lists without duplicates', () => {
    expect(parseEmailList('Admin@Example.com, finance@example.com, admin@example.com')).toEqual([
      'admin@example.com',
      'finance@example.com',
    ]);
    expect(parseEmailList('["one@example.com","two@example.com","one@example.com"]')).toEqual([
      'one@example.com',
      'two@example.com',
    ]);
  });

  it('uses ADMIN_NOTIFICATION_EMAILS before ADMIN_EMAIL', () => {
    process.env.ADMIN_NOTIFICATION_EMAILS = 'admin@example.com, finance@example.com';
    process.env.ADMIN_EMAIL = 'fallback@example.com';
    expect(getAdminNotificationEmails()).toEqual(['admin@example.com', 'finance@example.com']);
  });

  it('uses the verified booking sender by default', () => {
    delete process.env.BOOKING_EMAIL_FROM;
    delete process.env.TICKET_EMAIL_FROM;
    expect(getBookingEmailFrom()).toBe('NexaAfriqa <bookings@nexaafriqa.com>');
  });

  it('skips missing recipients before attempting delivery', async () => {
    process.env.RESEND_API_KEY = 'test-key';
    const result = await sendBookingEmail({
      key: 'stay:test:customer:',
      bookingType: 'stay',
      bookingId: 'test',
      audience: 'customer',
      to: '',
      subject: 'Test',
      heading: 'Test',
    });
    expect(result).toMatchObject({ sent: false, skipped: true, reason: 'missing-recipient' });
  });

  it('skips delivery when Resend is not configured', async () => {
    delete process.env.RESEND_API_KEY;
    const result = await sendBookingEmail({
      key: 'stay:test:customer:buyer@example.com',
      bookingType: 'stay',
      bookingId: 'test',
      audience: 'customer',
      to: 'buyer@example.com',
      subject: 'Test',
      heading: 'Test',
    });
    expect(result).toMatchObject({ sent: false, skipped: true, reason: 'missing-resend-api-key' });
  });
});
