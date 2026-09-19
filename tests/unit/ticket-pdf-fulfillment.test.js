import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ order: vi.fn(), tickets: vi.fn(), transaction: vi.fn(), entitlements: vi.fn(), email: vi.fn() }));
vi.mock("@/inngest/client", () => ({ inngest: { createFunction: (config, handler) => ({ config, handler }) } }));
vi.mock("@/lib/prisma", () => ({ default: { order: { findUnique: mocks.order }, ticket: { findMany: mocks.tickets }, $transaction: mocks.transaction } }));
vi.mock("@/lib/logger", () => ({ default: { child: () => ({ error: vi.fn() }) } }));
vi.mock("@/modules/entertainment/index.js", () => ({ createPurchaseEntitlements: mocks.entitlements }));
vi.mock("@/lib/ticketEmail.js", () => ({ sendTicketEmail: mocks.email }));
import { fulfillPaidOrders } from "@/inngest/functions";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.order.mockResolvedValue({ id: "o1", isPaid: true, status: "PAID", userId: "u1", orderItems: [{ product: { id: "p1" }, quantity: 1 }] });
  mocks.transaction.mockImplementation(fn => fn({ $queryRaw: vi.fn() }));
  mocks.tickets.mockResolvedValue([{ id: "t1", ticketCode: "CODE", attendeeEmail: "owner@example.com" }]);
});

it("durably queues paid tickets before email delivery and preserves completed work on retry", async () => {
  const completed = new Map();
  const step = {
    run: async (name, fn) => {
      if (!completed.has(name)) completed.set(name, await fn());
      return completed.get(name);
    },
    sendEvent: vi.fn().mockRejectedValueOnce(new Error("Queue unavailable")).mockResolvedValue({ ids: ["job"] }),
  };
  const run = () => fulfillPaidOrders.handler({ event: { data: { orderIds: ["o1"] } }, step });
  await expect(run()).rejects.toThrow("Queue unavailable");
  expect(mocks.email).not.toHaveBeenCalled();
  await run();
  expect(mocks.entitlements).toHaveBeenCalledTimes(1);
  expect(step.sendEvent).toHaveBeenLastCalledWith("queue-ticket-pdfs-o1", [expect.objectContaining({ name: "ticket/pdf.requested", data: { ticketId: "t1" } })]);
  expect(mocks.email).toHaveBeenCalledTimes(1);
});

it.each([{ isPaid: false, status: "PENDING" }, { isPaid: true, status: "REFUNDED" }])("does not queue ineligible orders: %j", async (order) => {
  mocks.order.mockResolvedValue(order);
  const step = { run: (_name, fn) => fn(), sendEvent: vi.fn() };
  await fulfillPaidOrders.handler({ event: { data: { orderIds: ["o1"] } }, step });
  expect(step.sendEvent).not.toHaveBeenCalled();
  expect(mocks.transaction).not.toHaveBeenCalled();
});

it.each(["VIP", "Student", "Early Bird"])("preserves a Pesapal purchase's %s tier through fulfillment and email", async (name) => {
  const product = { id: "p1", type: "IN_PERSON_SESSION" };
  const attendeeData = { name: "Guest", email: "guest@example.com" };
  mocks.order.mockResolvedValue({ id: "o1", isPaid: true, status: "PAID", paymentMethod: "PESAPAL", userId: "u1", orderItems: [{ product, quantity: 2, ticketTierId: "selected-tier", attendeeData }] });
  mocks.tickets.mockResolvedValue([{ id: "t1", ticketCode: "CODE", attendeeEmail: attendeeData.email, tier: { id: "selected-tier", name } }]);
  const step = { run: (_name, fn) => fn(), sendEvent: vi.fn() };
  await fulfillPaidOrders.handler({ event: { data: { orderIds: ["o1"] } }, step });
  expect(mocks.entitlements).toHaveBeenCalledWith(expect.objectContaining({ userId: "u1", orderId: "o1", product, quantity: 2, ticketTierId: "selected-tier", attendeeData }));
  expect(mocks.email).toHaveBeenCalledWith(expect.objectContaining({ ticketTier: name, to: attendeeData.email }));
  expect(step.sendEvent).toHaveBeenCalledWith("queue-ticket-pdfs-o1", [expect.objectContaining({ data: { ticketId: "t1" } })]);
});
