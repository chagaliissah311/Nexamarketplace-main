import { expect, it, vi } from "vitest";
import { resolveTicketDetails } from "@/lib/ticketDetails.js";

it.each(["VIP", "Student", "Early Bird"])("recovers %s from the correct event's purchased order item", async (name) => {
  const tier = { id: "purchased", name };
  const db = { eventTicketTier: { findFirst: vi.fn().mockResolvedValue(tier) } };
  const ticket = { eventId: "event", event: { productId: "product" }, tierId: "standard", tier: { name: "Standard Admission" }, seatLabel: "General Admission", order: { orderItems: [{ productId: "other", ticketTierId: "other-tier" }, { productId: "product", ticketTierId: "purchased" }] } };
  expect(await resolveTicketDetails(ticket, db)).toEqual({ ...ticket, tier, tierId: "purchased", seatLabel: null });
  expect(db.eventTicketTier.findFirst).toHaveBeenCalledWith({ where: { id: "purchased", eventId: "event" } });
});

it("preserves the issued tier and real seat when no purchased tier was recorded", async () => {
  const ticket = { tierId: "vip", tier: { id: "vip", name: "VIP" }, seatLabel: "A12", order: { orderItems: [] } };
  expect(await resolveTicketDetails(ticket, {})).toEqual(ticket);
  expect(await resolveTicketDetails(null, {})).toBeNull();
});

it("does not substitute standard admission if the recorded purchased tier is missing", async () => {
  const db = { eventTicketTier: { findFirst: vi.fn().mockResolvedValue(null) } };
  await expect(resolveTicketDetails({ eventId: "event", event: { productId: "p" }, order: { orderItems: [{ productId: "p", ticketTierId: "missing" }] } }, db)).rejects.toThrow("Purchased ticket tier could not be found");
});
