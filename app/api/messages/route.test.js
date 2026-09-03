import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, currentUser, checkRateLimit, ensureMessagingUser, sendConversationMessage } = vi.hoisted(() => ({
  auth: vi.fn(),
  currentUser: vi.fn(),
  checkRateLimit: vi.fn(),
  ensureMessagingUser: vi.fn(),
  sendConversationMessage: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({ auth, currentUser }));
vi.mock("@/lib/redisRateLimiter", () => ({ checkRateLimit }));
vi.mock("@/modules/messaging/index.js", () => ({ ensureMessagingUser, sendConversationMessage }));
vi.mock("@/lib/logger", () => ({ default: { child: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }) } }));

import { POST } from "@/app/api/messages/route.js";

const request = (body) => new Request("http://localhost/api/messages", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

describe("POST /api/messages", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.mockResolvedValue({ userId: "buyer_1" });
    currentUser.mockResolvedValue(null);
    checkRateLimit.mockResolvedValue({ allowed: true });
    ensureMessagingUser.mockResolvedValue({ id: "buyer_1" });
  });

  it("returns 404 when the vendor user does not exist", async () => {
    sendConversationMessage.mockRejectedValue(new Error("Vendor user not found"));

    const response = await POST(request({
      vendorId: "missing_vendor",
      body: "Hello",
    }));

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ error: "Vendor user not found" });
  });
});
