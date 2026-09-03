import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  default: {
    event: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
    },
  },
}));

import prisma from "@/lib/prisma";
import { findPublishedEventBySlug, findPublishedEvents } from "@/modules/entertainment/entertainment.repository.js";

describe("public event discovery", () => {
  beforeEach(() => vi.clearAllMocks());

  it("lists only events created through an organizer store", async () => {
    prisma.event.findMany.mockResolvedValue([]);

    await findPublishedEvents("PUBLISHED", 50);

    expect(prisma.event.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        status: "PUBLISHED",
        ticketingEnabled: true,
        storeId: { not: null },
        organizerName: { not: null },
      },
    }));
  });

  it("does not expose a store-product event through its public slug", async () => {
    prisma.event.findFirst.mockResolvedValue(null);

    await findPublishedEventBySlug("ordinary-store-product");

    expect(prisma.event.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        slug: "ordinary-store-product",
        status: "PUBLISHED",
        ticketingEnabled: true,
        storeId: { not: null },
        organizerName: { not: null },
      },
    }));
  });
});
