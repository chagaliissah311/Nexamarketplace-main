import { beforeEach, describe, expect, it, vi } from "vitest";

const accounts = {
  customer: { id: "user_customer_01", role: "BUYER", name: "Amina Otieno" },
  vendor: { id: "user_vendor_01", role: "VENDOR", name: "Brian Kiptoo" },
};

const { prisma, auth, currentUser, checkRateLimit } = vi.hoisted(() => ({
  prisma: {
    user: { findUnique: vi.fn(), create: vi.fn() },
    conversation: { findFirst: vi.fn(), findMany: vi.fn(), create: vi.fn(), update: vi.fn() },
    message: { create: vi.fn() },
  },
  auth: vi.fn(),
  currentUser: vi.fn(),
  checkRateLimit: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ default: prisma }));
vi.mock("@clerk/nextjs/server", () => ({ auth, currentUser }));
vi.mock("@/lib/redisRateLimiter", () => ({ checkRateLimit }));

import { GET, POST } from "@/app/api/messages/route.js";
import { findConversationsForUser } from "@/services/conversation.service.js";

const request = (body) => new Request("http://localhost/api/messages", {
  method: body ? "POST" : "GET",
  headers: { "Content-Type": "application/json" },
  ...(body ? { body: JSON.stringify(body) } : {}),
});

describe("messaging role journeys", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    checkRateLimit.mockResolvedValue({ allowed: true });
  });

  it("requires authentication before loading conversations", async () => {
    auth.mockResolvedValue({ userId: null });

    const response = await GET(request());

    expect(response.status).toBe(401);
  });

  it("allows a customer to start a conversation with a vendor", async () => {
    auth.mockResolvedValue({ userId: accounts.customer.id });
    prisma.user.findUnique
      .mockResolvedValueOnce(accounts.customer)
      .mockResolvedValueOnce(accounts.customer)
      .mockResolvedValueOnce({ ...accounts.vendor, store: { id: "store_vendor_01" } });
    prisma.conversation.findFirst.mockResolvedValue(null);
    prisma.conversation.create.mockResolvedValue({
      id: "conversation_01",
      buyerId: accounts.customer.id,
      vendorId: accounts.vendor.id,
      subject: "Question",
      buyer: accounts.customer,
      vendor: accounts.vendor,
      store: { id: "store_vendor_01", name: "Brian Media" },
    });
    prisma.message.create.mockResolvedValue({
      id: "message_01",
      conversationId: "conversation_01",
      senderId: accounts.customer.id,
      body: "Is this service available next week?",
    });

    const response = await POST(request({
      buyerId: accounts.customer.id,
      vendorId: accounts.vendor.id,
      productId: "product_01",
      subject: "Question",
      body: "Is this service available next week?",
    }));

    expect(response.status).toBe(201);
    expect(prisma.conversation.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ buyerId: accounts.customer.id, vendorId: accounts.vendor.id }),
    }));
    expect(prisma.message.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ senderId: accounts.customer.id }),
    }));
  });

  it("lets a vendor load customer conversations without requiring a store relation", async () => {
    prisma.user.findUnique.mockResolvedValue({ role: "VENDOR", store: null });
    prisma.conversation.findMany.mockResolvedValue([{ id: "conversation_01", vendorId: accounts.vendor.id, buyerId: accounts.customer.id }]);

    const conversations = await findConversationsForUser(accounts.vendor.id);

    expect(conversations).toHaveLength(1);
    expect(prisma.conversation.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { vendorId: accounts.vendor.id } }));
  });
});
