import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findOrder: vi.fn(),
  findTicket: vi.fn(),
  transaction: vi.fn(),
  createEntitlements: vi.fn(),
  lockEvents: vi.fn(),
  cancelled: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  default: {
    order: { findUnique: mocks.findOrder },
    ticket: { findMany: mocks.findTicket },
    $transaction: mocks.transaction,
  },
}));
vi.mock("@/modules/entertainment/index.js", () => ({ createPurchaseEntitlements: mocks.createEntitlements }));
vi.mock("@/modules/ambassadors/index.js", () => ({
  isCancelledTicketOrder: mocks.cancelled,
  lockTicketOrderEvents: mocks.lockEvents,
}));

import { fulfillPaidOrder } from "@/modules/orders";

beforeEach(() => {
  vi.resetAllMocks();
  const order = {
    id: "order-1",
    isPaid: true,
    status: "CONFIRMED",
    userId: null,
    orderItems: [{
      product: { id: "product-1", type: "IN_PERSON_SESSION" },
      quantity: 2,
      ticketTierId: "tier-1",
      attendeeData: { email: "guest@example.com" },
    }],
  };
  mocks.findOrder.mockResolvedValue(order);
  mocks.transaction.mockImplementation(async (callback) => callback({
    order: { findUnique: vi.fn().mockResolvedValue(order) },
    $queryRaw: vi.fn(),
  }));
  mocks.lockEvents.mockResolvedValue(new Map());
  mocks.cancelled.mockReturnValue(false);
  mocks.findTicket.mockResolvedValue([{ ticketCode: "TICKET-1" }]);
});

it("synchronously issues missing tickets for a paid order under the order lock", async () => {
  const result = await fulfillPaidOrder("order-1");

  expect(mocks.lockEvents).toHaveBeenCalledOnce();
  expect(mocks.createEntitlements).toHaveBeenCalledWith(expect.objectContaining({
    userId: null,
    orderId: "order-1",
    product: { id: "product-1", type: "IN_PERSON_SESSION" },
    quantity: 2,
    ticketTierId: "tier-1",
    attendeeData: { email: "guest@example.com" },
    sendEmail: false,
    capacityReserved: true,
  }));
  expect(result).toEqual([{ ticketCode: "TICKET-1" }]);
});

it.each([
  { isPaid: false, status: "ORDER_PLACED" },
  { isPaid: true, status: "REQUIRES_REVIEW" },
])("does not issue tickets for ineligible orders: %j", async (order) => {
  mocks.findOrder.mockResolvedValue({ ...order, id: "order-1", orderItems: [] });

  await expect(fulfillPaidOrder("order-1")).resolves.toEqual([]);

  expect(mocks.transaction).not.toHaveBeenCalled();
  expect(mocks.createEntitlements).not.toHaveBeenCalled();
});

it("does not fulfill an order cancelled while waiting for its lock", async () => {
  mocks.cancelled.mockReturnValue(true);

  await expect(fulfillPaidOrder("order-1")).resolves.toEqual([]);

  expect(mocks.createEntitlements).not.toHaveBeenCalled();
  expect(mocks.findTicket).not.toHaveBeenCalled();
});
