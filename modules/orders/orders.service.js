import { assertOrderTransition } from "./domain/order-status.js";
import {
  findOrderById,
  findOrderForCancellation,
  findOrderForPayment,
  findPaidOrderDownload,
  findPurchasedProduct,
  updateOrder,
} from "./orders.repository.js";

export async function transitionOrder(orderId, nextStatus, extraData = {}) {
  const order = await findOrderById(orderId, { select: { id: true, status: true } });
  if (!order) throw new Error("Order not found");
  assertOrderTransition(order.status, nextStatus);
  return updateOrder(orderId, { ...extraData, status: nextStatus });
}
export async function hasPurchasedProduct(userId, productId) { return Boolean(await findPurchasedProduct(userId, productId)); }

export async function authorizeOrderCancellation(userId, orderId) {
  const order = await findOrderForCancellation(orderId);
  if (!order) throw new Error("ORDER_NOT_FOUND");
  if (order.userId !== userId) throw new Error("ORDER_FORBIDDEN");
  if (!["BOOKING_REQUESTED", "VIEWING_SCHEDULED", "VIEWING_COMPLETED", "ORDER_PLACED"].includes(order.status)) {
    throw new Error("ORDER_NOT_CANCELLABLE");
  }
  return order;
}

export async function getPaidOrderDownload(userId, orderId) {
  const order = await findPaidOrderDownload(orderId, userId);
  if (!order) throw new Error("PAID_ORDER_NOT_FOUND");
  const item = order.orderItems.find(({ product }) => product?.downloadUrl && product.type === "DIGITAL_DOWNLOAD")
    || order.orderItems.find(({ product }) => product?.downloadUrl);
  if (!item?.product?.downloadUrl) throw new Error("DOWNLOAD_NOT_FOUND");
  return item.product;
}

export async function prepareOrderPayment(userId, orderId, { requestedMethod, phone }) {
  const order = await findOrderForPayment(orderId, userId);
  if (!order) throw new Error("ORDER_NOT_FOUND");
  if (order.isPaid) throw new Error("ORDER_ALREADY_PAID");
  const isRental = order.orderItems.some((item) => item.product?.category === "KENYAN_RENTAL_HOUSES");
  if (["CANCELLED", "REFUNDED"].includes(order.status) || (order.status === "COMPLETED" && !isRental)) {
    throw new Error("ORDER_NOT_PAYABLE");
  }
  const paymentMethod = requestedMethod || order.paymentMethod;
  if (paymentMethod !== "PESAPAL") throw new Error("PAYMENT_METHOD_UNSUPPORTED");
  const paymentPhone = phone || order.paymentPhone || order.mpesaPhone || "";
  await updateOrder(order.id, {
    paymentMethod,
    paymentPhone: paymentPhone || undefined,
    mpesaPhone: undefined,
    paymentInitiatedAt: new Date(),
    paymentExpiresAt: new Date(Date.now() + 15 * 60 * 1000),
    ...(order.status === "EXPIRED" ? { status: isRental ? "BOOKING_REQUESTED" : "ORDER_PLACED" } : {}),
  });
  return { orderId: order.id, paymentPhone };
}
