import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  createAuditLog: vi.fn(),
  createEventContestant: vi.fn(),
  listContestantEvents: vi.fn(),
  listEventContestants: vi.fn(),
  updateEventContestant: vi.fn(),
}));

vi.mock("@/lib/adminAuth", () => ({ requireAdmin: mocks.requireAdmin }));
vi.mock("@/modules/administration", () => ({ createAuditLog: mocks.createAuditLog }));
vi.mock("@/modules/contestants", () => ({
  createEventContestant: mocks.createEventContestant,
  listContestantEvents: mocks.listContestantEvents,
  listEventContestants: mocks.listEventContestants,
  updateEventContestant: mocks.updateEventContestant,
}));

import { GET, POST, PATCH } from "@/app/api/admin/contestants/route.js";

function request(url, method, body) {
  return new Request(url, {
    method,
    headers: { "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

describe("admin contestant route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireAdmin.mockResolvedValue({ authorized: true, userId: "admin-1" });
    mocks.createAuditLog.mockResolvedValue(true);
    mocks.listContestantEvents.mockResolvedValue([{ id: "event-1", title: "Talent Night", slug: "talent-night" }]);
    mocks.listEventContestants.mockResolvedValue({ event: { id: "event-1" }, contestants: [] });
    mocks.createEventContestant.mockResolvedValue({
      id: "contestant-1",
      eventId: "event-1",
      name: "Amina",
      email: "amina@example.com",
      referralCode: "TALENT-AMINA-ABCDEF01",
    });
    mocks.updateEventContestant.mockResolvedValue({ id: "contestant-1", eventId: "event-1", referralCode: "TALENT-AMINA-ABCDEF01", isActive: false });
  });

  it("requires admin access before reading or mutating contestants", async () => {
    mocks.requireAdmin.mockResolvedValue({ authorized: false, userId: null, reason: "Unauthorized" });

    const response = await POST(request("https://nexa.example/api/admin/contestants", "POST", {
      eventId: "event-1", name: "Amina", email: "amina@example.com",
    }));

    expect(response.status).toBe(401);
    expect(mocks.createEventContestant).not.toHaveBeenCalled();
  });

  it("creates a manual contestant, returns the generated code, and audits the change", async () => {
    const response = await POST(request("https://nexa.example/api/admin/contestants", "POST", {
      eventId: "event-1", name: "Amina", email: "amina@example.com", phone: "0712345678",
    }));

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toMatchObject({ contestant: { referralCode: "TALENT-AMINA-ABCDEF01" } });
    expect(mocks.createEventContestant).toHaveBeenCalledWith(expect.objectContaining({
      eventId: "event-1",
      name: "Amina",
      createdByUserId: "admin-1",
    }));
    expect(mocks.createAuditLog).toHaveBeenCalledWith(expect.objectContaining({
      entityType: "EVENT_CONTESTANT",
      entityId: "contestant-1",
      action: "EVENT_CONTESTANT_CREATED",
    }));
  });

  it("scopes the leaderboard request to its selected event", async () => {
    const response = await GET(request("https://nexa.example/api/admin/contestants?eventId=event-1", "GET"));

    expect(response.status).toBe(200);
    expect(mocks.listEventContestants).toHaveBeenCalledWith("event-1");
  });

  it("supports event-scoped deactivation and records an audit event", async () => {
    const response = await PATCH(request("https://nexa.example/api/admin/contestants", "PATCH", {
      action: "status", eventId: "event-1", contestantId: "contestant-1", isActive: false,
    }));

    expect(response.status).toBe(200);
    expect(mocks.updateEventContestant).toHaveBeenCalledWith({
      eventId: "event-1", contestantId: "contestant-1", isActive: false, regenerateCode: false,
    });
    expect(mocks.createAuditLog).toHaveBeenCalledWith(expect.objectContaining({ action: "EVENT_CONTESTANT_DEACTIVATED" }));
  });
});
