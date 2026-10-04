import { describe, expect, it, vi } from "vitest";
import { decryptRecurringPhone, encryptRecurringPhone } from "../../modules/fundraising/recurring-donation-crypto.js";

describe("monthly donor phone encryption", () => {
  it("round-trips the normalized number without storing plaintext", () => {
    vi.stubEnv("FUNDRAISING_PHONE_ENCRYPTION_KEY", "test-only-key-for-recurring-donations");
    const encrypted = encryptRecurringPhone("254712345678");
    expect(encrypted).not.toContain("254712345678");
    expect(decryptRecurringPhone(encrypted)).toBe("254712345678");
    vi.unstubAllEnvs();
  });

  it("fails closed when encryption configuration is missing", () => {
    vi.stubEnv("FUNDRAISING_PHONE_ENCRYPTION_KEY", "");
    expect(() => encryptRecurringPhone("254712345678")).toThrow("FUNDRAISING_PHONE_ENCRYPTION_KEY is required");
    vi.unstubAllEnvs();
  });
});