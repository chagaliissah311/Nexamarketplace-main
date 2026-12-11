import { beforeEach, describe, expect, it, vi } from "vitest";

const { prisma } = vi.hoisted(() => ({
  prisma: {
    $transaction: vi.fn(),
    $queryRaw: vi.fn(),
    ambassador: { findUnique: vi.fn(), create: vi.fn(), findMany: vi.fn(), count: vi.fn(), update: vi.fn() },
    event: { findMany: vi.fn(), findFirst: vi.fn() },
    eventAmbassador: { createMany: vi.fn(), findMany: vi.fn(), findUnique: vi.fn(), update: vi.fn(), create: vi.fn() },
    ambassadorAuditLog: { create: vi.fn() },
    referralClick: { groupBy: vi.fn() },
    commission: { findMany: vi.fn(), count: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn() },
  },
}));

vi.mock("@/lib/prisma", () => ({ default: prisma }));

import {
  applyForAmbassador,
  getAmbassadorDashboard,
  hasAmbassadorApplication,
  recordAmbassadorPayout,
  updateAmbassadorForAdmin,
  updateOrganizerEventAmbassador,
} from "@/modules/ambassadors";

describe("ambassador management", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    prisma.$transaction.mockImplementation((callback) => callback(prisma));
    prisma.ambassador.findUnique.mockResolvedValue(null);
    prisma.ambassador.findMany.mockResolvedValue([]);
    prisma.ambassador.count.mockResolvedValue(0);
    prisma.event.findMany.mockResolvedValue([]);
    prisma.event.findFirst.mockResolvedValue({ id: "event-1" });
    prisma.eventAmbassador.findMany.mockResolvedValue([]);
    prisma.eventAmbassador.findUnique.mockResolvedValue(null);
    prisma.ambassadorAuditLog.create.mockResolvedValue({});
  });

  it("creates a pending profile and event requests with a random non-guessable referral code", async () => {
    prisma.event.findMany.mockResolvedValue([{ id: "event-1" }, { id: "event-2" }]);
    prisma.ambassador.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);
    prisma.ambassador.create.mockImplementation(({ data }) => Promise.resolve({
      id: "ambassador-1",
      displayName: data.displayName,
      referralCode: data.referralCode,
      status: data.status,
      createdAt: new Date("2026-10-26T00:00:00Z"),
    }));

    const result = await applyForAmbassador("user-1", {
      displayName: "Taylor",
      eventIds: ["event-1", "event-2"],
    });

    expect(result).toMatchObject({
      displayName: "Taylor",
      status: "PENDING",
    });
    expect(result.referralCode).toMatch(/^AMB_[A-F0-9]{16}$/);
    expect(prisma.eventAmbassador.createMany).toHaveBeenCalledWith({
      data: [
        { ambassadorId: "ambassador-1", eventId: "event-1", status: "PENDING" },
        { ambassadorId: "ambassador-1", eventId: "event-2", status: "PENDING" },
      ],
      skipDuplicates: true,
    });
    expect(prisma.event.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        id: { in: ["event-1", "event-2"] },
        status: "PUBLISHED",
        ticketingEnabled: true,
        storeId: { not: null },
        organizerName: { not: null },
        store: { is: { isActive: true, status: "approved" } },
      }),
    }));
    expect(prisma.ambassadorAuditLog.create).toHaveBeenCalledOnce();
  });

  it("returns all eligible upcoming organizer events for the application options", async () => {
    const events = [
      { id: "event-1", title: "Concert", startsAt: new Date("2027-01-10T18:00:00Z") },
      { id: "event-2", title: "Festival", startsAt: new Date("2027-02-10T18:00:00Z") },
    ];
    prisma.event.findMany.mockResolvedValue(events);

    const result = await getAmbassadorDashboard("user-1");

    expect(result.applicantEvents).toEqual(events);
    expect(prisma.event.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        status: "PUBLISHED",
        ticketingEnabled: true,
        storeId: { not: null },
        organizerName: { not: null },
        startsAt: { gte: expect.any(Date) },
        store: { is: { isActive: true, status: "approved" } },
      }),
      orderBy: { startsAt: "asc" },
    }));
    expect(prisma.event.findMany.mock.calls[0][0]).not.toHaveProperty("take");
  });

  it("checks ambassador application status using only the signed-in user's profile", async () => {
    prisma.ambassador.findUnique.mockResolvedValue({ id: "ambassador-1" });

    await expect(hasAmbassadorApplication("user-1")).resolves.toBe(true);
    expect(prisma.ambassador.findUnique).toHaveBeenCalledWith({
      where: { userId: "user-1" },
      select: { id: true },
    });
  });

  it.each(["ACTIVE", "SUSPENDED"])("updates an ambassador account to %s without unknown Prisma fields", async (status) => {
    prisma.ambassador.findUnique.mockResolvedValue({
      id: "ambassador-1",
      status: "PENDING",
      commissionRate: "10.00",
    });
    prisma.ambassador.update.mockImplementation(async ({ data }) => ({
      id: "ambassador-1",
      status: data.status,
      commissionRate: data.commissionRate,
    }));

    await updateAmbassadorForAdmin({
      actorId: "admin-1",
      ambassadorId: "ambassador-1",
      status,
      commissionRate: 10,
    });

    expect(prisma.ambassador.update).toHaveBeenCalledWith({
      where: { id: "ambassador-1" },
      data: { status, commissionRate: 10 },
      select: { id: true, status: true, commissionRate: true },
    });
  });

  it("does not reveal buyer identity in the ambassador dashboard payload", async () => {
    prisma.ambassador.findUnique.mockResolvedValue({
      id: "ambassador-1",
      displayName: "Taylor",
      referralCode: "AMB_A1B2C3D4",
      promoCode: null,
      status: "ACTIVE",
      commissionRate: "10.00",
      createdAt: new Date("2026-10-01T00:00:00Z"),
      eventAssignments: [{
        id: "assignment-1",
        status: "ACTIVE",
        commissionRate: null,
        event: { id: "event-1", title: "Concert", slug: "concert", startsAt: new Date(), endsAt: null },
      }],
    });
    prisma.referralClick.groupBy.mockResolvedValue([]);
    prisma.$queryRaw.mockResolvedValue([{
      ambassadorId: "ambassador-1",
      ambassadorName: "Taylor",
      referralCode: "AMB_A1B2C3D4",
      eventId: "event-1",
      eventTitle: "Concert",
      status: "PENDING",
      orderCount: 1,
      ticketCount: 1,
      commissionAmountMinor: "1000",
    }]);
    prisma.commission.findMany.mockResolvedValue([{
      id: "commission-1",
      ticketCount: 1,
      commissionAmount: 1_000n,
      status: "PENDING",
      createdAt: new Date("2026-10-02T00:00:00Z"),
      paidAt: null,
      paidReference: null,
      event: { id: "event-1", title: "Concert", slug: "concert", startsAt: new Date(), endsAt: null },
      adjustments: [],
      order: { user: { email: "buyer@example.test", phoneNumber: "254700000001" } },
    }]);
    prisma.commission.count.mockResolvedValue(1);

    const result = await getAmbassadorDashboard("user-1");

    expect(result.summary.pending).toBe("10.00");
    expect(JSON.stringify(result)).not.toContain("buyer@example.test");
    expect(JSON.stringify(result)).not.toContain("254700000001");
  });

  it("surfaces a negative paid clawback balance without buyer identity", async () => {
    prisma.ambassador.findUnique.mockResolvedValue({
      id: "ambassador-1",
      displayName: "Taylor",
      referralCode: "AMB_A1B2C3D4",
      promoCode: null,
      status: "ACTIVE",
      commissionRate: "10.00",
      createdAt: new Date("2026-10-01T00:00:00Z"),
      eventAssignments: [],
    });
    prisma.referralClick.groupBy.mockResolvedValue([]);
    prisma.$queryRaw.mockResolvedValue([{
      ambassadorId: "ambassador-1",
      ambassadorName: "Taylor",
      referralCode: "AMB_A1B2C3D4",
      eventId: "event-1",
      eventTitle: "Concert",
      status: "PAID",
      orderCount: 1,
      ticketCount: 0,
      commissionAmountMinor: "-125",
    }]);
    prisma.commission.findMany.mockResolvedValue([{
      id: "commission-1",
      ticketCount: 1,
      commissionAmount: 1_000n,
      status: "PAID",
      createdAt: new Date("2026-10-02T00:00:00Z"),
      paidAt: new Date("2026-10-02T00:00:00Z"),
      paidReference: "MPESA-REF-1",
      event: { id: "event-1", title: "Concert", slug: "concert", startsAt: new Date(), endsAt: null },
      adjustments: [{ ticketCountDelta: -1, commissionAmountDelta: -1_125n }],
    }]);
    prisma.commission.count.mockResolvedValue(1);

    const result = await getAmbassadorDashboard("user-1");

    expect(result.summary.paid).toBe("-1.25");
    expect(result.commissions.items[0].amount).toBe("-1.25");
  });

  it("locks an approved commission and records the payout reference and audit entry", async () => {
    prisma.commission.findUnique.mockResolvedValue({
      id: "commission-1",
      ambassadorId: "ambassador-1",
      eventId: "event-1",
      status: "APPROVED",
      commissionAmount: 1_000n,
      adjustments: [{ commissionAmountDelta: -100n }],
    });
    prisma.commission.updateMany.mockResolvedValue({ count: 1 });

    const result = await recordAmbassadorPayout({
      actorId: "admin-1",
      commissionId: "commission-1",
      paidReference: "MPESA-REF-1",
    });

    expect(result).toMatchObject({ status: "PAID", paidReference: "MPESA-REF-1" });
    expect(prisma.commission.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "commission-1", status: "APPROVED" },
      data: expect.objectContaining({ status: "PAID", paidReference: "MPESA-REF-1" }),
    }));
    expect(prisma.ambassadorAuditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ action: "COMMISSION_PAID" }),
    }));
  });

  it("rejects event approvals outside the organizer's event scope", async () => {
    prisma.event.findFirst.mockResolvedValue(null);

    await expect(updateOrganizerEventAmbassador({
      userId: "organizer-1",
      actorId: "organizer-1",
      eventId: "other-event",
      ambassadorId: "ambassador-1",
      status: "ACTIVE",
      commissionRate: 10,
    })).rejects.toThrow("EVENT_FORBIDDEN");

    expect(prisma.eventAmbassador.create).not.toHaveBeenCalled();
  });
});
