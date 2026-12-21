import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findOrganizerEvent: vi.fn(),
  findOrganizerTier: vi.fn(),
  createOrganizerTier: vi.fn(),
  updateOrganizerTier: vi.fn(),
  removeOrganizerTier: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ default: {} }));
vi.mock("@/modules/identity", () => ({ findUser: vi.fn() }));
vi.mock("@/modules/entertainment/entertainment.repository.js", () => ({
  cancelOrganizerEventRecord: vi.fn(),
  createOrganizerCampaign: vi.fn(),
  createOrganizerCoupon: vi.fn(),
  createOrganizerEventWithProduct: vi.fn(),
  createOrganizerTier: mocks.createOrganizerTier,
  deleteOrganizerEventRecord: vi.fn(),
  disableEventStaff: vi.fn(),
  findEvent: vi.fn(),
  findEventBySlug: vi.fn(),
  findEventPreference: vi.fn(),
  findEventStaff: vi.fn(),
  findOrganizerEvent: mocks.findOrganizerEvent,
  findOrganizerTier: mocks.findOrganizerTier,
  findOrganizerWorkspace: vi.fn(),
  findPublishedEventBySlug: vi.fn(),
  findPublishedEvents: vi.fn(),
  findRecentEvents: vi.fn(),
  followOrganizer: vi.fn(),
  insertEvent: vi.fn(),
  recordCampaignClick: vi.fn(),
  recordEventView: vi.fn(),
  removeEventPreference: vi.fn(),
  removeOrganizerTier: mocks.removeOrganizerTier,
  saveEventPreference: vi.fn(),
  unfollowOrganizer: vi.fn(),
  updateOrganizerEvent: vi.fn(),
  updateOrganizerTier: mocks.updateOrganizerTier,
  upsertEventStaff: vi.fn(),
}));

import { manageOrganizerTier } from "@/modules/entertainment/entertainment.service.js";

describe("organizer group bundle tier management", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findOrganizerEvent.mockResolvedValue({ id: "event-1", storeId: "store-1" });
    mocks.findOrganizerTier.mockResolvedValue({ id: "tier-1", isGroupBundle: true });
    mocks.createOrganizerTier.mockResolvedValue({ id: "tier-1" });
    mocks.updateOrganizerTier.mockResolvedValue({ id: "tier-1" });
  });

  it("creates a fixed 4-paid/5-issued tier hidden unless explicitly enabled", async () => {
    await manageOrganizerTier("owner-1", {
      eventId: "event-1",
      isGroupBundle: true,
      price: 4000,
      capacity: 100,
    });

    expect(mocks.createOrganizerTier).toHaveBeenCalledWith(expect.objectContaining({
      eventId: "event-1",
      name: "Group Bundle - Buy 4 Get 1 Free",
      price: 4000,
      isActive: false,
      isGroupBundle: true,
      bundlePaidPasses: 4,
      bundleIssuedPasses: 5,
      bundleMaxPerOrder: 5,
    }));
  });

  it("allows activation only when the owner explicitly enables the tier", async () => {
    await manageOrganizerTier("owner-1", {
      eventId: "event-1",
      isGroupBundle: true,
      isActive: true,
      price: 4000,
    });
    expect(mocks.createOrganizerTier).toHaveBeenCalledWith(expect.objectContaining({ isActive: true }));
  });

  it("rejects tier creation when the signed-in user does not own the event store", async () => {
    mocks.findOrganizerEvent.mockResolvedValue(null);
    await expect(manageOrganizerTier("scanner-1", {
      eventId: "event-1",
      isGroupBundle: true,
      isActive: true,
      price: 4000,
    })).rejects.toThrow("EVENT_FORBIDDEN");
    expect(mocks.createOrganizerTier).not.toHaveBeenCalled();
  });

  it("does not allow converting an ordinary tier into a bundle", async () => {
    mocks.findOrganizerTier.mockResolvedValue({ id: "ordinary-tier", isGroupBundle: false });
    await expect(manageOrganizerTier("owner-1", {
      eventId: "event-1",
      tierId: "ordinary-tier",
      isGroupBundle: true,
      price: 4000,
    })).rejects.toThrow("TICKET_TIER_TYPE_IMMUTABLE");
    expect(mocks.updateOrganizerTier).not.toHaveBeenCalled();
  });

  it("does not allow converting a bundle tier into an ordinary tier", async () => {
    await expect(manageOrganizerTier("owner-1", {
      eventId: "event-1",
      tierId: "tier-1",
      price: 1000,
    })).rejects.toThrow("TICKET_TIER_TYPE_IMMUTABLE");
    expect(mocks.updateOrganizerTier).not.toHaveBeenCalled();
  });
});