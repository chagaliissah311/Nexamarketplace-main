import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  checkRateLimit: vi.fn(),
  listAdminTickets: vi.fn(),
  error: vi.fn(),
}));

vi.mock("@/lib/adminAuth", () => ({ requireAdmin: mocks.requireAdmin }));
vi.mock("@/lib/redisRateLimiter", () => ({ checkRateLimit: mocks.checkRateLimit }));
vi.mock("@/modules/ticketing", () => ({ listAdminTickets: mocks.listAdminTickets }));
vi.mock("@/lib/logger", () => ({ default: { child: () => ({ error: mocks.error }) } }));

import { GET } from "@/app/api/admin/tickets/route.js";

function request(query = "") {
  return new Request(`https://nexa.example/api/admin/tickets${query}`);
}

describe("admin ticket records route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("PHYSICAL_TICKETS_ENABLED", "false");
    mocks.requireAdmin.mockResolvedValue({ authorized: true, userId: "admin-1" });
    mocks.checkRateLimit.mockResolvedValue({ allowed: true });
    mocks.listAdminTickets.mockResolvedValue({
      tickets: [{
        id: "ticket-1",
        ticketCode: "NEXA-123",
        order: null,
      }],
      nextCursor: null,
      hasMore: false,
    });
  });

  afterEach(() => vi.unstubAllEnvs());

  it("returns ticket rows, including rows that have no order relation", async () => {
    const response = await GET(request());

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.json()).toMatchObject({
      tickets: [{ id: "ticket-1", ticketCode: "NEXA-123", order: null }],
      hasMore: false,
    });
    expect(mocks.listAdminTickets).toHaveBeenCalledWith({ cursor: null, take: 50 });
  });

  it("passes bounded pagination inputs to the ticket query", async () => {
    await GET(request("?cursor=ticket-cursor&limit=1000"));

    expect(mocks.listAdminTickets).toHaveBeenCalledWith({ cursor: "ticket-cursor", take: 100 });
  });

  it("requires admin authorization", async () => {
    mocks.requireAdmin.mockResolvedValue({ authorized: false, userId: null });

    const response = await GET(request());

    expect(response.status).toBe(401);
    expect(mocks.listAdminTickets).not.toHaveBeenCalled();
  });

  it("advertises physical payment reporting only when the feature is enabled", async () => {
    vi.stubEnv("PHYSICAL_TICKETS_ENABLED", "true");

    const response = await GET(request());

    expect(await response.json()).toMatchObject({ physicalTicketsEnabled: true });
  });
});
