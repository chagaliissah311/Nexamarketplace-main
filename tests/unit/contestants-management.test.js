import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const prisma = vi.hoisted(() => ({
  event: { findFirst: vi.fn(), findMany: vi.fn(), findUnique: vi.fn() },
  eventContestant: { create: vi.fn(), findMany: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({ default: prisma }));

import {
  createEventContestant,
  generateContestantReferralCode,
  listEventContestants,
  normalizeContestantCode,
  resolveContestantAttribution,
} from "@/modules/contestants";
import { signContestantReferral, verifyContestantReferral } from "@/lib/contestantAttribution";

const originalSecret = process.env.CONTESTANT_ATTRIBUTION_SECRET;

describe("contestant referral management", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.CONTESTANT_ATTRIBUTION_SECRET = "test-contestant-secret";
  });

  afterEach(() => {
    if (originalSecret === undefined) delete process.env.CONTESTANT_ATTRIBUTION_SECRET;
    else process.env.CONTESTANT_ATTRIBUTION_SECRET = originalSecret;
  });

  it("normalizes codes and generates readable bounded codes", () => {
    expect(normalizeContestantCode(" talent-amina-1a2b ")).toBe("TALENT-AMINA-1A2B");
    expect(normalizeContestantCode("bad code!")).toBe("");
    expect(generateContestantReferralCode("Amína Charles", "abcdef01")).toBe("TALENT-AMINA-CHARLES-ABCDEF01");
    expect(generateContestantReferralCode("A very long contestant name for a competition", "abcdef01").length).toBeLessThanOrEqual(32);
  });

  it("retries a database code collision before creating the contestant", async () => {
    prisma.event.findFirst.mockResolvedValue({ id: "event-1" });
    prisma.eventContestant.create
      .mockRejectedValueOnce({ code: "P2002", meta: { target: ["referralCode"] } })
      .mockResolvedValueOnce({ id: "contestant-1", eventId: "event-1", referralCode: "TALENT-AMINA-ABCDEF01" });

    const result = await createEventContestant({
      eventId: "event-1",
      name: "Amina",
      email: "Amina@Example.com",
      phone: " 0712345678 ",
      createdByUserId: "admin-1",
    });

    expect(result.id).toBe("contestant-1");
    expect(prisma.eventContestant.create).toHaveBeenCalledTimes(2);
    expect(prisma.eventContestant.create.mock.calls[1][0].data).toMatchObject({
      eventId: "event-1",
      name: "Amina",
      email: "amina@example.com",
      phone: "0712345678",
      createdByUserId: "admin-1",
    });
  });

  it("reports only paid, non-refunded orders and active issued tickets", async () => {
    prisma.event.findUnique.mockResolvedValue({ id: "event-1", title: "Talent Night", slug: "talent-night", status: "PUBLISHED" });
    prisma.eventContestant.findMany.mockResolvedValue([{
      id: "contestant-1",
      name: "Amina",
      orders: [
        { id: "order-1", tickets: [{ price: 200 }, { price: 0 }] },
        { id: "order-2", tickets: [{ price: 300 }] },
      ],
    }]);

    const result = await listEventContestants("event-1");

    expect(prisma.eventContestant.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { eventId: "event-1" },
      include: { orders: expect.objectContaining({
        where: expect.objectContaining({
          isPaid: true,
          status: { notIn: expect.arrayContaining(["CANCELLED", "REFUNDED", "REQUIRES_REVIEW"]) },
        }),
        select: { id: true, tickets: { where: { eventId: "event-1", status: "ACTIVE" }, select: { price: true } } },
      }) },
    }));
    expect(result.contestants[0]).toMatchObject({
      orderCount: 2,
      paidTicketCount: 2,
      freeTicketCount: 1,
      issuedTicketCount: 3,
    });
  });

  it("resolves only a signed current code belonging to the requested event", async () => {
    const token = signContestantReferral({
      contestantId: "contestant-1",
      code: "TALENT-AMINA-ABCDEF01",
      eventId: "event-1",
      secret: "test-contestant-secret",
    });
    expect(verifyContestantReferral(token, { secret: "wrong-secret" })).toBeNull();
    prisma.eventContestant.findFirst.mockResolvedValue({ id: "contestant-1", referralCode: "TALENT-AMINA-ABCDEF01" });

    await expect(resolveContestantAttribution({ eventId: "event-1", referralTokens: [token] })).resolves.toEqual({
      id: "contestant-1",
      referralCode: "TALENT-AMINA-ABCDEF01",
    });
    expect(prisma.eventContestant.findFirst).toHaveBeenCalledWith({
      where: { id: "contestant-1", eventId: "event-1", referralCode: "TALENT-AMINA-ABCDEF01", isActive: true },
      select: { id: true, referralCode: true },
    });
  });
});
