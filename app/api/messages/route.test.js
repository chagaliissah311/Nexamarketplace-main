import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, currentUser, checkRateLimit, ensureMessagingUser, sendConversationMessage, sendNotification, getCurrentAccessibleStore } = vi.hoisted(() => ({
  auth: vi.fn(),
  currentUser: vi.fn(),
  checkRateLimit: vi.fn(),
  ensureMessagingUser: vi.fn(),
  sendConversationMessage: vi.fn(),
  sendNotification: vi.fn(),
  getCurrentAccessibleStore: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({ auth, currentUser }));
vi.mock("@/lib/redisRateLimiter", () => ({ checkRateLimit }));
vi.mock("@/modules/messaging/index.js", () => ({ ensureMessagingUser, sendConversationMessage }));
vi.mock("@/modules/notifications/index.js", () => ({ sendNotification }));
vi.mock("@/modules/stores", () => ({ getCurrentAccessibleStore }));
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
    sendNotification.mockResolvedValue({ id: "notification_1" });
    getCurrentAccessibleStore.mockResolvedValue(null);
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

  it("notifies the vendor after the buyer sends a message", async () => {
    const conversation = { id: "conversation_1", buyerId: "buyer_1", vendorId: "vendor_1" };
    const message = { id: "message_1", body: "Hello vendor" };
    sendConversationMessage.mockResolvedValue({ conversation, message });

    const response = await POST(request({ vendorId: "vendor_1", body: "Hello vendor" }));

    expect(response.status).toBe(201);
    expect(sendNotification).toHaveBeenCalledWith({
      userId: "vendor_1",
      type: "MESSAGE_RECEIVED",
      title: "New message",
      body: "Hello vendor",
    });
  });

  it("uses the server-validated active store when a manager replies", async () => {
    getCurrentAccessibleStore.mockResolvedValue({ id: "landlord-store" });
    sendConversationMessage.mockResolvedValue({
      conversation: { id: "conversation_1", buyerId: "buyer_1", vendorId: "landlord-owner" },
      message: { id: "message_1" },
    });

    const response = await POST(request({
      buyerId: "buyer_1",
      vendorId: "landlord-owner",
      storeId: "forged-store",
      body: "Hello",
    }));

    expect(response.status).toBe(201);
    expect(sendConversationMessage).toHaveBeenCalledWith("buyer_1", expect.objectContaining({
      storeId: "landlord-store",
    }));
  });
});
