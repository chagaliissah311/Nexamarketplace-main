import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ orders: vi.fn(), issue: vi.fn(), access: vi.fn(), transaction: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ default: { order: { findMany: mocks.orders }, $transaction: mocks.transaction } }));
vi.mock("@/modules/entertainment/index.js", () => ({ createPurchaseEntitlements: mocks.issue }));
vi.mock("@/modules/payments/index.js", () => ({ reconcilePendingMpesaOrdersForUser: vi.fn(), reconcilePendingPesapalOrdersForUser: vi.fn() }));
vi.mock("@/modules/access/access.repository.js", () => ({ findUserAccess: mocks.access }));
vi.mock("@/lib/logger", () => ({ default: { child: () => ({ warn: vi.fn() }) } }));
vi.mock("@/lib/ticketQr", () => ({ createTicketQrCode: vi.fn() }));

import { getUserAccessLibrary } from "@/modules/access";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.access.mockResolvedValue([[], [], []]);
  mocks.transaction.mockImplementation(async (callback) => callback({ transactionClient: true }));
});

it("preserves each paid order item's tier and attendee when repairing access", async () => {
  const product = { id: "event-product", type: "IN_PERSON_SESSION" };
  const attendeeData = { name: "VIP Guest", email: "guest@example.com" };
  mocks.orders.mockResolvedValue([{ id: "paid-order", orderItems: [
    { product, quantity: 2, ticketTierId: "vip", attendeeData },
    { product, quantity: 1, ticketTierId: "student", attendeeData: null },
  ] }]);
  await getUserAccessLibrary("buyer");
  expect(mocks.orders).toHaveBeenCalledWith(expect.objectContaining({ select: expect.objectContaining({ orderItems: { select: { quantity: true, product: true, ticketTierId: true, attendeeData: true } } }) }));
  expect(mocks.issue).toHaveBeenNthCalledWith(1, { userId: "buyer", orderId: "paid-order", product, quantity: 2, ticketTierId: "vip", attendeeData, db: expect.objectContaining({ transactionClient: true }) });
  expect(mocks.issue).toHaveBeenNthCalledWith(2, { userId: "buyer", orderId: "paid-order", product, quantity: 1, ticketTierId: "student", attendeeData: null, db: expect.objectContaining({ transactionClient: true }) });
});

it("continues repairing unrelated orders when a deleted event is skipped", async () => {
  const product = { id: "event-product", type: "IN_PERSON_SESSION" };
  mocks.orders.mockResolvedValue([{ id: "paid-order", orderItems: [
    { product, quantity: 1, ticketTierId: "deleted-event-tier", attendeeData: null },
    { product: { ...product, id: "active-event-product" }, quantity: 1, ticketTierId: "active-tier", attendeeData: null },
  ] }]);
  mocks.issue.mockRejectedValueOnce(new Error("EVENT_DELETED"));

  await expect(getUserAccessLibrary("buyer")).resolves.toMatchObject({ grants: [], tickets: [], subscriptions: [] });

  expect(mocks.issue).toHaveBeenCalledTimes(2);
});
