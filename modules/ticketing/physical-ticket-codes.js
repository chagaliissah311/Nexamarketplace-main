import { randomInt } from "node:crypto";

export const PHYSICAL_TICKET_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function createPhysicalTicketShortCode() {
  const chars = Array.from({ length: 8 }, () =>
    PHYSICAL_TICKET_CODE_ALPHABET[randomInt(PHYSICAL_TICKET_CODE_ALPHABET.length)]
  );
  return `CGT-${chars.slice(0, 4).join("")}-${chars.slice(4).join("")}`;
}

export function createPhysicalTicketShortCodes(quantity) {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 2000) {
    throw new Error("INVALID_PHYSICAL_TICKET_QUANTITY");
  }

  const codes = new Set();
  while (codes.size < quantity) codes.add(createPhysicalTicketShortCode());
  return [...codes];
}

export function getPayFirstTierPrice(tier) {
  if (!tier || !tier.isActive) throw new Error("TICKET_TIER_INACTIVE");
  if (tier.price === null || tier.price === undefined) {
    throw new Error("TICKET_TIER_PRICE_REQUIRED");
  }
  const price = Number(tier.price);
  if (!Number.isInteger(price) || price < 10) {
    throw new Error("TICKET_TIER_PRICE_INVALID");
  }
  return price;
}
