import { beforeEach, describe, expect, it, vi } from "vitest";

const prisma = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  $transaction: vi.fn(),
  conversation: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
  },
  message: {
    updateMany: vi.fn(),
  },
}));
const { findAccessibleStore } = vi.hoisted(() => ({
  findAccessibleStore: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ default: prisma }));
vi.mock("@/modules/stores", () => ({ findAccessibleStore }));

import {
  findConversationsForUser,
  findConversationWithMessages,
  sendConversationMessage,
} from "@/modules/messaging/index.js";

describe("messaging inbox", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prisma.message.updateMany.mockResolvedValue({ count: 0 });
  });

  it("lets a vendor contact another vendor as a buyer", async () => {
    prisma.user.findUnique.mockImplementation(async ({ where }) => ({ id: where.id, role: "VENDOR", store: { id: `store_${where.id}` } }));
    prisma.$transaction.mockResolvedValue({ conversation: { id: "conversation_1" } });
    await expect(sendConversationMessage("vendor_1", { buyerId: "vendor_1", vendorId: "vendor_2", body: "Hello" })).resolves.toBeDefined();
    expect(prisma.$transaction).toHaveBeenCalled();
  });

  it("still rejects messages to the same account", async () => {
    prisma.user.findUnique.mockResolvedValue({ id: "vendor_1", role: "VENDOR" });
    await expect(sendConversationMessage("vendor_1", { buyerId: "vendor_1", vendorId: "vendor_1", body: "Hello" })).rejects.toThrow("You cannot message yourself");
  });

  it("loads conversations where the user is either buyer or vendor", async () => {
    prisma.conversation.findMany.mockResolvedValue([]);

    await findConversationsForUser("user_1");

    expect(prisma.conversation.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { OR: [{ buyerId: "user_1" }, { vendorId: "user_1" }] },
      select: expect.objectContaining({ buyer: expect.any(Object), vendor: expect.any(Object) }),
      skip: 0,
      take: 26,
    }));
  });

  it("scopes vendor conversations to the selected store", async () => {
    prisma.conversation.findMany.mockResolvedValue([]);

    await findConversationsForUser("manager_1", { storeId: "landlord_store" });

    expect(prisma.conversation.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { OR: [{ buyerId: "manager_1" }, { storeId: "landlord_store" }] },
    }));
  });

  it("allows a store manager to read only conversations for their active store", async () => {
    prisma.conversation.findUnique.mockResolvedValue({
      id: "conversation_1",
      buyerId: "buyer_1",
      vendorId: "landlord_owner",
      storeId: "landlord_store",
      messages: [],
      _count: { messages: 0 },
    });

    await expect(findConversationWithMessages("conversation_1", "manager_1", {
      storeId: "landlord_store",
    })).resolves.toMatchObject({ storeId: "landlord_store" });
    await expect(findConversationWithMessages("conversation_1", "manager_1", {
      storeId: "other_store",
    })).rejects.toThrow("Forbidden");
  });

  it("allows an authorized store manager to reply as the store workspace", async () => {
    findAccessibleStore.mockResolvedValue({ id: "landlord_store", userId: "landlord_owner" });
    prisma.user.findUnique.mockImplementation(async ({ where }) => ({
      id: where.id,
      role: where.id === "buyer_1" ? "BUYER" : "VENDOR",
      store: { id: `store_${where.id}` },
    }));
    const tx = {
      conversation: {
        findFirst: vi.fn().mockResolvedValue({ id: "conversation_1", subject: "Existing conversation" }),
        create: vi.fn().mockResolvedValue({ id: "conversation_1", subject: null }),
        update: vi.fn().mockResolvedValue({}),
      },
      message: { create: vi.fn().mockResolvedValue({ id: "message_1", body: "Hello" }) },
    };
    prisma.$transaction.mockImplementation((operation) => operation(tx));

    await sendConversationMessage("manager_1", {
      buyerId: "buyer_1",
      vendorId: "landlord_owner",
      storeId: "landlord_store",
      body: "Hello",
    });

    expect(findAccessibleStore).toHaveBeenCalledWith("manager_1", "landlord_store");
    expect(tx.conversation.findFirst).toHaveBeenCalledWith({
      where: { buyerId: "buyer_1", vendorId: "landlord_owner", storeId: "landlord_store" },
    });
    expect(tx.conversation.create).not.toHaveBeenCalled();
  });

  it("returns the latest message page in chronological display order", async () => {
    prisma.conversation.findUnique.mockResolvedValue({
      id: "conversation_1",
      buyerId: "user_1",
      vendorId: "user_2",
      messages: [
        { id: "newest", body: "I&amp;#39;m ready", createdAt: new Date("2026-08-29T12:02:00Z") },
        { id: "older", body: "I&#39;m interested", createdAt: new Date("2026-08-29T12:01:00Z") },
      ],
      _count: { messages: 2 },
    });

    const conversation = await findConversationWithMessages("conversation_1", "user_1");

    expect(prisma.conversation.findUnique).toHaveBeenCalledWith(expect.objectContaining({
      include: expect.objectContaining({
        messages: expect.objectContaining({ orderBy: { createdAt: "desc" }, take: 50 }),
      }),
    }));
    expect(conversation.messages.map((message) => message.id)).toEqual(["older", "newest"]);
    expect(conversation.messages.map((message) => message.body)).toEqual(["I'm interested", "I'm ready"]);
  });
});
