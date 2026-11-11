import { assertOrderTransition } from "./domain/order-status.js";
import {
  findOrderById,
  findOrderForCancellation,
  findOrderForPayment,
  findOrderForInvoice,
  findReceiptByCode,
  findPaidOrderDownload,
  findPurchasedProduct,
  findUserRole,
  invoiceCodeExists,
  issueOrderInvoice,
  findStoreOrders,
  transitionStoreOrder,
  updateOrder,
} from "./orders.repository.js";
import { v4 as uuidv4 } from "uuid";
import { isPaymentProviderEnabled } from "@/lib/paymentProviderAvailability";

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
  if (!["BOOKING_REQUESTED", "VIEWING_SCHEDULED", "VIEWING_COMPLETED", "ORDER_PLACED", "CONFIRMED"].includes(order.status)) {
    throw new Error("ORDER_NOT_CANCELLABLE");
  }
  if (order.tickets?.length) {
    const event = order.tickets[0].event;
    if (!event?.allowCancellation || new Date(event.startsAt).getTime() - Date.now() < 48 * 60 * 60 * 1000) throw new Error("ORDER_NOT_CANCELLABLE");
    if (order.tickets.some((ticket) => ticket.status === "USED")) throw new Error("ORDER_NOT_CANCELLABLE");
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
  const requestedProvider = String(requestedMethod || order.paymentMethod || "").trim().toUpperCase();
  const paymentMethod = requestedProvider === "MPESA" ? "NEXAPAY" : requestedProvider;
  if (!isPaymentProviderEnabled(paymentMethod)) throw new Error("PAYMENT_METHOD_UNSUPPORTED");
  const paymentPhone = phone || order.paymentPhone || order.mpesaPhone || "";
  await updateOrder(order.id, {
    paymentMethod,
    paymentPhone: paymentPhone || undefined,
    mpesaPhone: undefined,
    paymentInitiatedAt: new Date(),
    paymentExpiresAt: new Date(Date.now() + 15 * 60 * 1000),
    ...(order.status === "EXPIRED" ? { status: isRental ? "BOOKING_REQUESTED" : "ORDER_PLACED" } : {}),
  });
  return { orderId: order.id, paymentPhone, paymentMethod };
}

export async function getInvoiceOrder(userId, orderId) {
  let order = await findOrderForInvoice(orderId);
  if (!order) throw new Error("ORDER_NOT_FOUND");
  const currentUser = await findUserRole(userId);
  if (order.userId !== userId && currentUser?.role !== "ADMIN" && order.store?.userId !== userId) {
    throw new Error("ORDER_FORBIDDEN");
  }
  if (!order.invoiceCode) {
    const year = new Date().getFullYear();
    let invoiceCode;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const candidate = `INV-${year}-${uuidv4().slice(0, 8).toUpperCase()}`;
      if (!await invoiceCodeExists(candidate)) { invoiceCode = candidate; break; }
    }
    invoiceCode ||= `INV-${year}-${uuidv4().slice(0, 12).toUpperCase()}`;
    order = await issueOrderInvoice(order.id, invoiceCode);
  }
  return order;
}

const sellerStatuses = new Set(["ORDER_PLACED", "BOOKING_REQUESTED", "CONFIRMED", "COMPLETED", "CANCELLED", "VIEWING_SCHEDULED", "VIEWING_COMPLETED"]);
export function listStoreOrders(storeId, { status, page = 1, limit = 20 }) {
  return findStoreOrders(storeId, status, Math.max(1, page), Math.min(Math.max(1, limit), 100));
}
export function updateStoreOrder(storeId, orderId, status) {
  if (!sellerStatuses.has(status)) throw new Error("INVALID_STATUS");
  return transitionStoreOrder(storeId, orderId, status);
}
export const getReceiptVerification = (receiptCode) => findReceiptByCode(receiptCode);
