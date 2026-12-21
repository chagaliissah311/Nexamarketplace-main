import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createTicketQrCode: vi.fn(async (ticketCode) => `qr:${ticketCode}`),
  sendTicketEmail: vi.fn(),
  findUser: vi.fn().mockResolvedValue({ id: "buyer-1", name: "Buyer", email: "buyer@example.com" }),
}));

vi.mock("@/lib/prisma", () => ({ default: {} }));
vi.mock("@/lib/ticketQr", () => ({ createTicketQrCode: mocks.createTicketQrCode }));
vi.mock("@/lib/ticketEmail", () => ({ sendTicketEmail: mocks.sendTicketEmail }));
vi.mock("@/modules/identity", () => ({ findUser: mocks.findUser }));

import { createPurchaseEntitlements } from "@/modules/entertainment/entertainment.service.js";

function transactionDb(existingTickets = []) {
  const event = { id: "event-1", title: "Festival", startsAt: new Date("2030-01-01"), venue: "Nairobi" };
  const tier = {
    id: "bundle-tier",
    eventId: event.id,
    name: "Group Bundle - Buy 4 Get 1 Free",
    price: 4000,
    isGroupBundle: true,
  };
  const createdTickets = [];
  return {
    event: {
      findFirst: vi.fn().mockResolvedValue(event),
      update: vi.fn().mockResolvedValue(event),
    },
    eventTicketTier: {
      findFirst: vi.fn().mockResolvedValue(tier),
      update: vi.fn().mockResolvedValue({}),
    },
    ticket: {
      findMany: vi.fn().mockResolvedValue(existingTickets),
      create: vi.fn(async ({ data }) => {
        const ticket = { id: `ticket-${createdTickets.length + 1}`, ...data };
        createdTickets.push(ticket);
        return ticket;
      }),
    },
    eventAuditLog: { create: vi.fn().mockResolvedValue({}) },
    orderBundle: { update: vi.fn().mockResolvedValue({}) },
    createdTickets,
  };
}

const purchase = (db, bundle) => createPurchaseEntitlements({
  userId: "buyer-1",
  orderId: "order-1",
  product: { id: "event-product", type: "IN_PERSON_SESSION", name: "Festival", price: 1000 },
  quantity: 1,
  ticketTierId: "bundle-tier",
  attendeeData: { name: "Buyer", email: "buyer@example.com" },
  bundles: [bundle],
  capacityReserved: true,
  sendEmail: false,
  db,
});

describe("group bundle pass issuance", () => {
  beforeEach(() => vi.clearAllMocks());

  it("creates five distinct ticket records and marks only pass five free", async () => {
    const db = transactionDb();
    const result = await purchase(db, { id: "order-bundle-1", bundleGroupId: "00000000-0000-4000-8000-000000000001", paidAmountCents: 400000, status: "PAID" });

    expect(result).toHaveLength(5);
    expect(new Set(result.map((ticket) => ticket.ticketCode)).size).toBe(5);
    expect(new Set(result.map((ticket) => ticket.qrCode)).size).toBe(5);
    expect(result.map((ticket) => ticket.bundleIndex)).toEqual([1, 2, 3, 4, 5]);
    expect(result.map((ticket) => ticket.isBundleFreePass)).toEqual([false, false, false, false, true]);
    expect(result.map((ticket) => Number(ticket.price))).toEqual([1000, 1000, 1000, 1000, 0]);
    expect(result.every((ticket) => ticket.bundleGroupId === "00000000-0000-4000-8000-000000000001")).toBe(true);
    expect(db.orderBundle.update).toHaveBeenCalledWith({ where: { id: "order-bundle-1" }, data: { status: "ISSUED" } });
  });

  it("returns a complete existing group on retry without creating duplicate tickets", async () => {
    const bundleGroupId = "00000000-0000-4000-8000-000000000002";
    const existing = Array.from({ length: 5 }, (_, index) => ({ id: `existing-${index}`, bundleGroupId, bundleIndex: index + 1 }));
    const db = transactionDb(existing);

    const result = await purchase(db, { id: "order-bundle-2", bundleGroupId, paidAmountCents: 400000, status: "ISSUED" });

    expect(result).toEqual(existing);
    expect(db.ticket.create).not.toHaveBeenCalled();
  });

  it("rejects incomplete prior issuance instead of silently completing a partial bundle", async () => {
    const db = transactionDb([{ id: "partial-ticket", bundleGroupId: "00000000-0000-4000-8000-000000000003", bundleIndex: 1 }]);

    await expect(purchase(db, { id: "order-bundle-3", bundleGroupId: "00000000-0000-4000-8000-000000000003", paidAmountCents: 400000, status: "PAID" }))
      .rejects.toThrow("GROUP_BUNDLE_PARTIAL_ISSUANCE");
    expect(db.ticket.create).not.toHaveBeenCalled();
  });
});