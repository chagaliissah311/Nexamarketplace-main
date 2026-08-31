import { describe, expect, it } from 'vitest';
import { buildCampaignTrackingUrl, eventMatchesFilters, normalizeEventFilters } from '@/lib/eventDiscovery';

describe('event marketing helpers', () => {
  it('adds promo tracking parameters to campaign URLs', () => {
    const url = buildCampaignTrackingUrl('https://nexafriqa.com/events/summer-night', 'email', 'launch-week', 'friend-ref');

    expect(url).toContain('utm_source=email');
    expect(url).toContain('utm_medium=launch-week');
    expect(url).toContain('utm_campaign=friend-ref');
  });

  it('normalizes event filter values for public discovery', () => {
    const filters = normalizeEventFilters({
      search: 'Nexa',
      location: 'Nairobi',
      category: 'MUSIC',
      priceMax: '2500',
      dateRange: 'this-weekend',
    });

    expect(filters.search).toBe('nexa');
    expect(filters.location).toBe('Nairobi');
    expect(filters.category).toBe('MUSIC');
    expect(filters.priceMax).toBe(2500);
    expect(filters.dateRange).toBe('this-weekend');
  });

  it('filters results by search, location, price and weekend', () => {
    const event = { title: 'Nairobi Jazz Night', venue: 'Westlands, Nairobi', startsAt: '2026-09-05T18:00:00Z', ticketTiers: [{ price: 1500 }] };
    expect(eventMatchesFilters(event, { search: 'jazz', location: 'Nairobi', priceMax: 2000, dateRange: 'this-weekend' }, new Date('2026-08-30T10:00:00Z'))).toBe(true);
    expect(eventMatchesFilters(event, { priceMax: 1000 })).toBe(false);
  });

  it('searches organizer names, performers, and words in any order', () => {
    const event = { title: 'Jazz Under the Stars', venue: 'Nairobi Arboretum', organizerName: 'Nexa Live', performers: ['Amani Quartet'], startsAt: '2026-09-05T18:00:00Z' };
    expect(eventMatchesFilters(event, { search: 'live nexa' })).toBe(true);
    expect(eventMatchesFilters(event, { search: 'amani' })).toBe(true);
    expect(eventMatchesFilters(event, { search: 'missing artist' })).toBe(false);
  });
});
