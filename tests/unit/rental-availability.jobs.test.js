import { beforeEach, describe, expect, it, vi } from "vitest";

const { prisma, inngest } = vi.hoisted(() => ({
  prisma: {
    product: { findMany: vi.fn(), updateMany: vi.fn(), findFirst: vi.fn() },
    rentalAvailabilityWatch: { findMany: vi.fn(), updateMany: vi.fn() },
    notification: { create: vi.fn() },
    $transaction: vi.fn(),
  },
  inngest: { send: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({ default: prisma }));
vi.mock("../../inngest/client.js", () => ({ inngest }));

import {
  getAvailabilityJobCutoffs,
  getRentalAvailabilityStatus,
  notifyAvailabilityWatchBatch,
  processRentalAvailabilityReminderBatch,
  queueRentalAvailabilityChanged,
} from "@/modules/rentals/rental-events.service.js";

describe("rental availability jobs", () => {
  beforeEach(() => vi.clearAllMocks());

  it("classifies full, limited, paused, and available inventory", () => {
    expect(getRentalAvailabilityStatus({ availableUnits: 0, totalUnits: 8 })).toBe("FULLY_BOOKED");
    expect(getRentalAvailabilityStatus({ availableUnits: 2, totalUnits: 8 })).toBe("LIMITED");
    expect(getRentalAvailabilityStatus({ availableUnits: 8, totalUnits: 8 })).toBe("AVAILABLE");
    expect(getRentalAvailabilityStatus({ availableUnits: 3, totalUnits: 8, availabilityPaused: true })).toBe("PAUSED");
  });

  it("uses exact 14 and 30 day reminder cutoffs", () => {
    const now = new Date("2026-10-20T12:00:00.000Z");
    const result = getAvailabilityJobCutoffs(now);
    expect(result.reminderCutoff.toISOString()).toBe("2026-10-06T12:00:00.000Z");
    expect(result.unconfirmedCutoff.toISOString()).toBe("2026-09-20T12:00:00.000Z");
  });

  it("queues Algolia indexing for availability changes and watchers only on zero to positive", async () => {
    await queueRentalAvailabilityChanged({ productId: "rental-1", previousCount: 0, nextCount: 2 });
    expect(inngest.send).toHaveBeenCalledWith([
      { name: "rental/availability.reindex", data: { productId: "rental-1" } },
      { name: "rental/availability.notify", data: { productId: "rental-1" } },
    ]);

    inngest.send.mockClear();
    await queueRentalAvailabilityChanged({ productId: "rental-1", previousCount: 2, nextCount: 1 });
    expect(inngest.send).toHaveBeenCalledWith([{ name: "rental/availability.reindex", data: { productId: "rental-1" } }]);
  });

  it("claims and queues stale reminders and marks only a bounded stale batch unconfirmed", async () => {
    const updatedAt = new Date("2026-10-01T00:00:00.000Z");
    prisma.product.findMany
      .mockResolvedValueOnce([{ id: "r1", name: "Home", availabilityUpdatedAt: updatedAt, store: { userId: "owner-1" } }])
      .mockResolvedValueOnce([{ id: "r2", availabilityUpdatedAt: new Date("2026-09-01T00:00:00.000Z") }]);
    prisma.product.updateMany.mockResolvedValue({ count: 1 });
    inngest.send.mockResolvedValue({ ids: ["queued"] });

    const result = await processRentalAvailabilityReminderBatch(new Date("2026-10-20T00:00:00.000Z"));

    expect(result).toMatchObject({ remindersQueued: 1, markedUnconfirmed: 1, batchSize: 50 });
    expect(prisma.product.findMany).toHaveBeenCalledTimes(2);
    expect(prisma.product.findMany.mock.calls.every(([args]) => args.take === 50)).toBe(true);
    expect(inngest.send).toHaveBeenCalledWith([expect.objectContaining({
      name: "notification/send",
      id: `rental-availability-reminder-r1-${updatedAt.getTime()}`,
    })]);
    expect(inngest.send).toHaveBeenCalledWith([{ name: "rental/availability.reindex", data: { productId: "r2" } }]);
  });

  it("creates one in-app notice per claimed watch and leaves later batches queued", async () => {
    prisma.product.findFirst.mockResolvedValue({ id: "r1", name: "Home" });
    prisma.rentalAvailabilityWatch.findMany.mockResolvedValue([{ id: "watch-1", userId: "guest-1" }]);
    prisma.$transaction.mockImplementation(async (callback) => callback({
      rentalAvailabilityWatch: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
      notification: { create: prisma.notification.create },
    }));
    prisma.notification.create.mockResolvedValue({ id: "notice-1" });

    const result = await notifyAvailabilityWatchBatch("r1");

    expect(result).toEqual({ notified: 1, hasMore: false });
    expect(prisma.notification.create).toHaveBeenCalledWith({ data: expect.objectContaining({ userId: "guest-1", type: "RENTAL_AVAILABLE" }) });
    expect(prisma.rentalAvailabilityWatch.findMany).toHaveBeenCalledWith(expect.objectContaining({ take: 50 }));
  });
});
