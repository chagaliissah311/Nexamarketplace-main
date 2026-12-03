import { describe, expect, it } from "vitest";
import {
  createPhysicalTicketShortCode,
  createPhysicalTicketShortCodes,
  getPayFirstTierPrice,
  PHYSICAL_TICKET_CODE_ALPHABET,
} from "@/modules/ticketing/physical-ticket-codes.js";

describe("pay-first physical ticket codes", () => {
  it("uses the required format and alphabet", () => {
    const code = createPhysicalTicketShortCode();
    const allowed = new RegExp(`^[${PHYSICAL_TICKET_CODE_ALPHABET}]{4}$`);
    const [prefix, first, second] = code.split("-");

    expect(prefix).toBe("CGT");
    expect(first).toMatch(allowed);
    expect(second).toMatch(allowed);
  });

  it("returns unique codes for a batch", () => {
    const codes = createPhysicalTicketShortCodes(1000);
    expect(codes).toHaveLength(1000);
    expect(new Set(codes).size).toBe(1000);
  });

  it("rejects invalid quantities", () => {
    expect(() => createPhysicalTicketShortCodes(0)).toThrow("INVALID_PHYSICAL_TICKET_QUANTITY");
    expect(() => createPhysicalTicketShortCodes(2001)).toThrow("INVALID_PHYSICAL_TICKET_QUANTITY");
  });

  it("requires an active tier with a valid saved price", () => {
    expect(getPayFirstTierPrice({ isActive: true, price: "300.00" })).toBe(300);
    expect(() => getPayFirstTierPrice({ isActive: false, price: 300 })).toThrow("TICKET_TIER_INACTIVE");
    expect(() => getPayFirstTierPrice({ isActive: true, price: null })).toThrow("TICKET_TIER_PRICE_REQUIRED");
    expect(() => getPayFirstTierPrice({ isActive: true, price: -1 })).toThrow("TICKET_TIER_PRICE_INVALID");
    expect(() => getPayFirstTierPrice({ isActive: true, price: 0 })).toThrow("TICKET_TIER_PRICE_INVALID");
    expect(() => getPayFirstTierPrice({ isActive: true, price: 10.5 })).toThrow("TICKET_TIER_PRICE_INVALID");
  });
});
