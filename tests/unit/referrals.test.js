import { describe, expect, it } from 'vitest';
import { buildReferralShareLink, buildReferralCode } from '@/lib/referralShare';

describe('referral share helpers', () => {
  it('builds a stable referral code from a user id', () => {
    expect(buildReferralCode('user_1234567890')).toBe('USER1234');
  });

  it('creates a shareable referral URL with origin and code', () => {
    expect(buildReferralShareLink('https://nexafriqa.com', 'USER1234')).toBe('https://nexafriqa.com/?ref=USER1234');
  });
});
