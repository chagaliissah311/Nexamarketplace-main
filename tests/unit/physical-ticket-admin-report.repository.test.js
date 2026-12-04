import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ findMany: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ default: { ticket: { findMany: mocks.findMany } } }));

import { readAdminTickets } from "@/modules/ticketing/ticketing.repository.js";

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("PHYSICAL_TICKETS_ENABLED", "false");
  mocks.findMany.mockResolvedValue([]);
});

afterEach(() => vi.unstubAllEnvs());

describe("admin physical-ticket reporting query", () => {
  it("preserves the existing ticket selection with the feature disabled", async () => {
    await readAdminTickets({ take: 20 });

    const select = mocks.findMany.mock.calls[0][0].select;
    expect(select).not.toHaveProperty("shortCode");
    expect(select).not.toHaveProperty("physicalBatch");
  });

  it("selects only saved payment and batch reporting fields when enabled", async () => {
    vi.stubEnv("PHYSICAL_TICKETS_ENABLED", "true");

    await readAdminTickets({ take: 20 });

    const select = mocks.findMany.mock.calls[0][0].select;
    expect(select).toMatchObject({
      shortCode: true,
      paymentStatus: true,
      paymentMethod: true,
      paidAt: true,
      physicalBatch: { select: { tierPriceKes: true, batchNumber: true, label: true } },
    });
  });
});
