import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  upsert: vi.fn(),
  getUser: vi.fn(),
  createClerkClient: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  default: { user: { findUnique: mocks.findUnique, upsert: mocks.upsert } },
}));

vi.mock("@clerk/nextjs/server", () => ({
  createClerkClient: mocks.createClerkClient,
}));

import { ensureAuthenticatedUser } from "@/lib/ensureAuthenticatedUser";

describe("ensureAuthenticatedUser", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("CLERK_SECRET_KEY", "test-key");
    vi.stubEnv("ADMIN_EMAIL", "");
    mocks.createClerkClient.mockReturnValue({
      users: { getUser: mocks.getUser },
    });
    mocks.getUser.mockResolvedValue({
      primaryEmailAddress: { emailAddress: "shared@example.test" },
      fullName: "Test User",
      imageUrl: "https://example.test/avatar.png",
    });
    mocks.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: "another-user" });
    mocks.upsert.mockResolvedValue({ id: "clerk-user-1" });
  });

  afterEach(() => vi.unstubAllEnvs());

  it("uses a Clerk-ID placeholder when the primary email belongs to another local user", async () => {
    await ensureAuthenticatedUser("clerk-user-1");

    expect(mocks.upsert).toHaveBeenCalledWith({
      where: { id: "clerk-user-1" },
      update: {
        email: "clerk-user-1@clerk.local",
        name: "Test User",
        image: "https://example.test/avatar.png",
      },
      create: {
        id: "clerk-user-1",
        email: "clerk-user-1@clerk.local",
        name: "Test User",
        image: "https://example.test/avatar.png",
        role: "BUYER",
      },
    });
  });

  it("retries with a Clerk-ID placeholder if the email becomes taken during synchronization", async () => {
    mocks.findUnique
      .mockReset()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);
    mocks.upsert
      .mockRejectedValueOnce({ code: "P2002" })
      .mockResolvedValueOnce({ id: "clerk-user-1" });

    await ensureAuthenticatedUser("clerk-user-1");

    expect(mocks.upsert).toHaveBeenNthCalledWith(2, {
      where: { id: "clerk-user-1" },
      update: {
        email: "clerk-user-1@clerk.local",
        name: "Test User",
        image: "https://example.test/avatar.png",
      },
      create: {
        id: "clerk-user-1",
        email: "clerk-user-1@clerk.local",
        name: "Test User",
        image: "https://example.test/avatar.png",
        role: "BUYER",
      },
    });
  });
});
