import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ orders: vi.fn(), issue: vi.fn(), access: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ default: { order: { findMany: mocks.orders } } }));
vi.mock("@/modules/entertainment/index.js", () => ({ createPurchaseEntitlements: mocks.issue }));
vi.mock("@/modules/payments/index.js", () => ({ reconcilePendingMpesaOrdersForUser: vi.fn(), reconcilePendingPesapalOrdersForUser: vi.fn() }));
vi.mock("@/modules/access/access.repository.js", () => ({ findUserAccess: mocks.access }));
vi.mock("@/lib/logger", () => ({ default: { child: () => ({ warn: vi.fn() }) } }));
vi.mock("@/lib/ticketQr", () => ({ createTicketQrCode: vi.fn() }));

import { getUserAccessLibrary } from "@/modules/access/access.service.js";

beforeEach(() => { vi.clearAllMocks(); mocks.access.mockResolvedValue([[], [], []]); });

it("preserves each paid order item's tier and attendee when repairing access", async () => {
  const product = { id: "event-product", type: "IN_PERSON_SESSION" };
  const attendeeData = { name: "VIP Guest", email: "guest@example.com" };
  mocks.orders.mockResolvedValue([{ id: "paid-order", orderItems: [
    { product, quantity: 2, ticketTierId: "vip", attendeeData },
    { product, quantity: 1, ticketTierId: "student", attendeeData: null },
  ] }]);
  await getUserAccessLibrary("buyer");
  expect(mocks.orders).toHaveBeenCalledWith(expect.objectContaining({ select: expect.objectContaining({ orderItems: { select: { quantity: true, product: true, ticketTierId: true, attendeeData: true } } }) }));
  expect(mocks.issue).toHaveBeenNthCalledWith(1, { userId: "buyer", orderId: "paid-order", product, quantity: 2, ticketTierId: "vip", attendeeData });
  expect(mocks.issue).toHaveBeenNthCalledWith(2, { userId: "buyer", orderId: "paid-order", product, quantity: 1, ticketTierId: "student", attendeeData: null });
});
