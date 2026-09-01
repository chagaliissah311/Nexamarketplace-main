import { describe, it, expect, vi } from "vitest";
import { createEventForProduct, createPurchaseEntitlements } from "@/services/entertainmentFlow.js";

vi.mock("@/modules/identity", () => ({
  findUser: vi.fn().mockResolvedValue(null),
}));

vi.mock("@/lib/prisma", () => ({
  default: {
    event: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
    eventTicketTier: { findFirst: vi.fn(), create: vi.fn() },
    ticket: { count: vi.fn(), create: vi.fn(), findMany: vi.fn() },
    eventWaitlistEntry: { create: vi.fn() },
    subscriptionPlan: { findFirst: vi.fn(), create: vi.fn() },
    userSubscription: { create: vi.fn() },
    accessGrant: { create: vi.fn() },
    store: { findUnique: vi.fn() },
  },
}));

describe("entertainment flow", () => {
  it("creates an event and tier for a live product", async () => {
    const prisma = (await import("@/lib/prisma")).default;
    prisma.event.findFirst.mockResolvedValue(null);
    prisma.event.create.mockResolvedValue({ id: "event_1" });
    prisma.eventTicketTier.create.mockResolvedValue({ id: "tier_1" });

    const result = await createEventForProduct({ id: "prod_1", name: "Launch Night", price: 100, maxCapacity: 300, description: "Live show" }, { title: "Launch Night" });

    expect(result.id).toBe("event_1");
    expect(prisma.event.create).toHaveBeenCalled();
    expect(prisma.eventTicketTier.create).toHaveBeenCalled();
  });

  it("creates access grants for digital purchases", async () => {
    const prisma = (await import("@/lib/prisma")).default;
    prisma.event.findFirst.mockResolvedValue(null);
    prisma.event.create.mockResolvedValue({ id: "event_1" });
    prisma.eventTicketTier.create.mockResolvedValue({ id: "tier_1" });
    prisma.ticket.findMany.mockResolvedValue([]);
    prisma.ticket.create.mockResolvedValue({ id: "ticket_1" });
    prisma.accessGrant.create.mockResolvedValue({ id: "grant_1" });

    const result = await createPurchaseEntitlements({ userId: "user_1", orderId: "order_1", product: { id: "prod_2", name: "Demo Pack", type: "DIGITAL_DOWNLOAD", price: 50, description: "Pack" }, quantity: 1 });

    expect(result).toEqual([]);
    expect(prisma.accessGrant.create).toHaveBeenCalled();
  });

  it("does not duplicate tickets when an order already produced entitlements", async () => {
    const prisma = (await import("@/lib/prisma")).default;
    prisma.event.findFirst.mockResolvedValue({ id: "event_1" });
    prisma.event.update.mockResolvedValue({ id: "event_1", title: "Launch Night", venue: "Nairobi" });
    prisma.ticket.count.mockResolvedValue(2);
    prisma.ticket.findMany.mockResolvedValue([{ id: "existing_ticket" }]);
    prisma.eventTicketTier.findFirst.mockResolvedValue({ id: "tier_1", name: "Standard Admission" });
    prisma.ticket.create.mockResolvedValue({ id: "new_ticket_1" });

    const result = await createPurchaseEntitlements({
      userId: "user_1",
      orderId: "order_1",
      product: { id: "prod_live", name: "Launch Night", type: "IN_PERSON_SESSION", price: 100, maxCapacity: 300, description: "Live show" },
      quantity: 2,
    });

    expect(result.length).toBeGreaterThanOrEqual(1);
    expect(prisma.ticket.create).toHaveBeenCalledTimes(1);
  });
});
