import { assertOrderTransition } from "./domain/order-status.js";
import { findOrderById, findPurchasedProduct, updateOrder } from "./orders.repository.js";

export async function transitionOrder(orderId, nextStatus, extraData = {}) {
  const order = await findOrderById(orderId, { select: { id: true, status: true } });
  if (!order) throw new Error("Order not found");
  assertOrderTransition(order.status, nextStatus);
  return updateOrder(orderId, { ...extraData, status: nextStatus });
}
export async function hasPurchasedProduct(userId, productId) { return Boolean(await findPurchasedProduct(userId, productId)); }
