import { describe, expect, it } from "vitest";
import {
  AMBASSADOR_REFERRAL_TTL_SECONDS,
  chooseAmbassadorAttribution,
  isSelfReferral,
  signAmbassadorReferral,
  verifyAmbassadorReferral,
} from "@/lib/ambassadorAttribution";

describe("ambassador referral attribution", () => {
  it("accepts signed referral tokens only until their 30-day expiry", () => {
    const now = 1_800_000_000_000;
    const token = signAmbassadorReferral({
      code: "amb_a81x",
      eventId: "event-1",
      now,
      secret: "test-signing-secret",
    });

    expect(verifyAmbassadorReferral(token, { now: now + 1, secret: "test-signing-secret" }))
      .toEqual({
        code: "AMB_A81X",
        eventId: "event-1",
        expiresAt: now + AMBASSADOR_REFERRAL_TTL_SECONDS * 1000,
      });
    expect(verifyAmbassadorReferral(token, {
      now: now + AMBASSADOR_REFERRAL_TTL_SECONDS * 1000,
      secret: "test-signing-secret",
    })).toBeNull();
    expect(verifyAmbassadorReferral(token, { now, secret: "different-secret" })).toBeNull();
  });

  it("gives a valid entered promo code precedence over the last valid link", () => {
    expect(chooseAmbassadorAttribution({
      promoCandidate: { eligible: true, ambassadorId: "promo-ambassador" },
      linkCandidate: { eligible: true, ambassadorId: "link-ambassador" },
    })).toMatchObject({ ambassadorId: "promo-ambassador", source: "PROMO_CODE" });
  });

  it("falls back to a valid link when the entered promo code is not eligible", () => {
    expect(chooseAmbassadorAttribution({
      promoCandidate: { eligible: false, ambassadorId: "suspended-ambassador" },
      linkCandidate: { eligible: true, ambassadorId: "link-ambassador" },
    })).toMatchObject({ ambassadorId: "link-ambassador", source: "LINK" });
  });

  it("blocks self-referrals by account, normalized email, or Kenyan phone", () => {
    const buyer = { buyerUserId: "buyer-1", buyerEmails: [" Buyer@Example.com "], buyerPhones: ["0712 345 678"] };
    expect(isSelfReferral({ ...buyer, ambassadorUserId: "another-user", ambassadorEmail: "buyer@example.com" })).toBe(true);
    expect(isSelfReferral({ ...buyer, ambassadorUserId: "another-user", ambassadorPhone: "+254 712 345 678" })).toBe(true);
    expect(isSelfReferral({ ...buyer, ambassadorUserId: "buyer-1" })).toBe(true);
    expect(isSelfReferral({
      ...buyer,
      ambassadorUserId: "another-user",
      ambassadorEmail: "ambassador@example.com",
      ambassadorPhone: "+254 700 000 000",
    })).toBe(false);
  });
});
