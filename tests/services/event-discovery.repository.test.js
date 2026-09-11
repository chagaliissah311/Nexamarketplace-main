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
import { getPublicEvent, listEvents } from "@/modules/entertainment/index.js";

describe("public event discovery", () => {
  beforeEach(() => vi.clearAllMocks());

  it("lists only events created through an organizer store", async () => {
    prisma.event.findMany.mockResolvedValue([]);

    await listEvents({ status: "PUBLISHED", limit: 50 });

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

    await getPublicEvent("ordinary-store-product");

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
