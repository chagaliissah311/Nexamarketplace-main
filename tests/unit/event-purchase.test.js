import { describe, expect, it } from 'vitest';
import { buildEventPurchaseUrl } from '@/lib/eventPurchase';

describe('buildEventPurchaseUrl', () => {
  it('adds the event title to the event ticket search flow', () => {
    const url = buildEventPurchaseUrl({ title: 'Nexa Launch Night' });

    expect(url).toBe('/search?type=IN_PERSON_SESSION&search=Nexa%20Launch%20Night');
  });

  it('uses the event slug when no title is available', () => {
    expect(buildEventPurchaseUrl({ slug: 'summer-festival' })).toBe('/search?type=IN_PERSON_SESSION&search=summer-festival');
  });
});
