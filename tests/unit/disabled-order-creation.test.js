import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ findOrder: vi.fn(), updateOrder: vi.fn(), findProducts: vi.fn(), findRental: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ default: { product: { findMany: mocks.findProducts } } }));
vi.mock("@/modules/entertainment/index.js", () => ({ createPurchaseEntitlements: vi.fn() }));
vi.mock("@/modules/orders/orders.repository.js", () => ({ findOrderForPayment: mocks.findOrder, updateOrder: mocks.updateOrder }));
vi.mock("@/modules/rentals/index.js", () => ({ findRentalById: mocks.findRental }));
vi.mock("@/modules/stores/index.js", () => ({ getPublicStore: vi.fn() }));
vi.mock("@/modules/bookings/bookings.repository.js", () => ({}));

import { placeOrder } from "@/modules/orders/checkout.service.js";
import { prepareOrderPayment } from "@/modules/orders/orders.service.js";
import { requestRentalViewing } from "@/modules/bookings/bookings.service.js";

beforeEach(() => vi.clearAllMocks());

it("rejects cart and ticket orders before reserving stock or tickets", async () => {
  await expect(placeOrder("buyer", { items: [{ productId: "ticket", quantity: 1 }], paymentMethod: "RETIRED_GATEWAY" })).rejects.toThrow("not supported");
  expect(mocks.findProducts).not.toHaveBeenCalled();
});

it.each(["ORDER_PLACED", "EXPIRED", "VIEWING_SCHEDULED"])("does not reset an existing %s order for payment", async (status) => {
  mocks.findOrder.mockResolvedValue({ id: "order", paymentMethod: "RETIRED_GATEWAY", isPaid: false, status, orderItems: [] });
  await expect(prepareOrderPayment("buyer", "order", {})).rejects.toThrow("PAYMENT_METHOD_UNSUPPORTED");
  expect(mocks.updateOrder).not.toHaveBeenCalled();
});

it("blocks rental viewing checkout before creating a pending booking", async () => {
  await expect(requestRentalViewing("buyer", { rentalId: "rental" })).rejects.toMatchObject({ code: "PAYMENT_PROVIDER_DISABLED" });
  expect(mocks.findRental).not.toHaveBeenCalled();
});
