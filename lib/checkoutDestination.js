export function isTicketPurchase(items = []) {
  return items.some((item) => item.ticketTierId || ["IN_PERSON_SESSION", "LIVE_STREAM_EVENT"].includes((item.product || item).type));
}

export function checkoutDestination(orders, items) {
  const ticketPurchase = isTicketPurchase(items || orders.flatMap((order) => order.orderItems || []));
  const query = new URLSearchParams({ payment: "pending" });
  const ticketOrders = orders.filter((order) => isTicketPurchase(order.orderItems));
  for (const order of ticketPurchase && ticketOrders.length ? ticketOrders : orders) query.append("orderId", order.id);
  return `${ticketPurchase ? "/access" : "/orders"}?${query}`;
}
