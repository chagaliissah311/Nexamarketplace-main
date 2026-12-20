import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  reconcilePendingPayHeroVotesForUser: vi.fn(),
  getUserVoteHistory: vi.fn(),
  calls: [],
}));

vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth }));
vi.mock("@/modules/voting/index.js", () => ({
  createVoteRecord: vi.fn(),
  getActiveOptions: vi.fn(),
  getUserVoteHistory: mocks.getUserVoteHistory,
  formatKes: vi.fn(),
  getPollById: vi.fn(),
  listPolls: vi.fn(),
  getVoteCatalog: vi.fn(),
  reconcilePendingPayHeroVotesForUser: mocks.reconcilePendingPayHeroVotesForUser,
}));

import { GET } from "@/app/api/votes/route.js";

describe("vote history route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.calls.length = 0;
    mocks.auth.mockResolvedValue({ userId: "user_1" });
    mocks.reconcilePendingPayHeroVotesForUser.mockImplementation(async () => {
      mocks.calls.push("reconcile");
    });
    mocks.getUserVoteHistory.mockImplementation(async () => {
      mocks.calls.push("history");
      return [{ id: "vote_1", paymentStatus: "COMPLETED" }];
    });
  });

  it("reconciles the signed-in user's PayHero votes before returning history", async () => {
    const response = await GET(new Request("https://example.test/api/votes?history=me"));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      success: true,
      data: [{ id: "vote_1", paymentStatus: "COMPLETED" }],
    });
    expect(mocks.reconcilePendingPayHeroVotesForUser).toHaveBeenCalledWith("user_1");
    expect(mocks.calls).toEqual(["reconcile", "history"]);
  });

  it("does not run provider reconciliation for unauthenticated history requests", async () => {
    mocks.auth.mockResolvedValue({ userId: null });

    const response = await GET(new Request("https://example.test/api/votes?history=me"));

    expect(response.status).toBe(401);
    expect(mocks.reconcilePendingPayHeroVotesForUser).not.toHaveBeenCalled();
    expect(mocks.getUserVoteHistory).not.toHaveBeenCalled();
  });
});