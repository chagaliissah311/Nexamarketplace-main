import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  default: {
    event: { findMany: vi.fn() },
    ticket: { findMany: vi.fn() },
    eventCheckIn: { findMany: vi.fn() },
    eventWaitlistEntry: { findMany: vi.fn() },
    subscriptionPlan: { findMany: vi.fn() },
  },
}));

import { getEntertainmentAdminAnalytics } from "@/services/adminAnalytics.js";

const prisma = (await import("@/lib/prisma")).default;

describe("admin entertainment analytics", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("aggregates event check-in and subscription metrics", async () => {
    prisma.event.findMany.mockResolvedValue([
      { id: "event_1", title: "Live Showcase", venue: "Nairobi", startsAt: new Date("2026-09-10T19:00:00Z"), status: "PUBLISHED" },
    ]);
    prisma.ticket.findMany.mockResolvedValue([
      { eventId: "event_1", price: 1500 },
      { eventId: "event_1", price: 1500 },
    ]);
    prisma.eventCheckIn.findMany.mockResolvedValue([{ eventId: "event_1" }]);
    prisma.eventWaitlistEntry.findMany.mockResolvedValue([{ eventId: "event_1" }]);
    prisma.subscriptionPlan.findMany.mockResolvedValue([
      { id: "plan_1", name: "VIP Access", slug: "vip-access", interval: "month", price: 3000, subscriptions: [{ id: "sub_1", status: "ACTIVE" }] },
    ]);

    const analytics = await getEntertainmentAdminAnalytics();

    expect(analytics.totalEvents).toBe(1);
    expect(analytics.totalTicketsIssued).toBe(2);
    expect(analytics.totalCheckedIn).toBe(1);
    expect(analytics.events[0].ticketsSold).toBe(2);
    expect(analytics.planStats[0].activeSubscribers).toBe(1);
  });
});
