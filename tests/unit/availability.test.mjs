import { describe, expect, it } from 'vitest';
import { buildAvailabilityCalendar } from '../../lib/availability.js';

describe('buildAvailabilityCalendar', () => {
  it('marks busy and booked dates correctly', () => {
    const calendar = buildAvailabilityCalendar({
      availabilityBlocks: [{ date: '2024-06-12T00:00:00.000Z', isBusy: true, note: 'Vendor marked this date as busy' }],
      bookingSlots: [{ startDate: '2024-06-14T00:00:00.000Z', endDate: '2024-06-16T00:00:00.000Z' }],
      startDate: '2024-06-10T00:00:00.000Z',
      days: 5,
    });

    expect(calendar[0].status).toBe('AVAILABLE');
    expect(calendar[2].status).toBe('BUSY');
    expect(calendar[4].status).toBe('BOOKED');
  });
});
