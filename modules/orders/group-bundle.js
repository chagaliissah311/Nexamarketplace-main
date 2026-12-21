export const GROUP_BUNDLE_PAID_PASSES = 4;
export const GROUP_BUNDLE_ISSUED_PASSES = 5;
export const GROUP_BUNDLE_MAX_PER_ORDER = 5;

export function getOrderItemIssuedQuantity(item) {
  if (Array.isArray(item?.bundles) && item.bundles.length > 0) {
    return item.bundles.length * GROUP_BUNDLE_ISSUED_PASSES;
  }
  return Number(item?.quantity) || 0;
}

export function getOrderItemPaidQuantity(item) {
  if (Array.isArray(item?.bundles) && item.bundles.length > 0) {
    return item.bundles.length * GROUP_BUNDLE_PAID_PASSES;
  }
  return Number(item?.quantity) || 0;
}

export function aggregateGroupBundleLines(lines) {
  const result = [];
  const bundleIndexes = new Map();
  for (const line of lines) {
    if (!line.isGroupBundle) {
      result.push(line);
      continue;
    }
    const quantity = Number(line.item?.quantity);
    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new Error("INVALID_GROUP_BUNDLE_QUANTITY");
    }
    const key = `${line.eventId}:${line.ticketTierId}`;
    const existingIndex = bundleIndexes.get(key);
    if (existingIndex == null) {
      if (quantity > GROUP_BUNDLE_MAX_PER_ORDER) throw new Error("GROUP_BUNDLE_LIMIT_EXCEEDED");
      bundleIndexes.set(key, result.length);
      result.push({ ...line, item: { ...line.item }, bundleCount: quantity, issuedQuantity: quantity * GROUP_BUNDLE_ISSUED_PASSES });
      continue;
    }
    const existing = result[existingIndex];
    const bundleCount = existing.bundleCount + quantity;
    if (bundleCount > GROUP_BUNDLE_MAX_PER_ORDER) throw new Error("GROUP_BUNDLE_LIMIT_EXCEEDED");
    existing.bundleCount = bundleCount;
    existing.issuedQuantity = bundleCount * GROUP_BUNDLE_ISSUED_PASSES;
    existing.item.quantity = bundleCount;
  }
  return result;
}

export function allocateBundlePassPrices(paidAmountCents) {
  const amount = Number(paidAmountCents);
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error("INVALID_GROUP_BUNDLE_AMOUNT");
  }
  const base = Math.floor(amount / GROUP_BUNDLE_PAID_PASSES);
  const remainder = amount % GROUP_BUNDLE_PAID_PASSES;
  return Array.from({ length: GROUP_BUNDLE_ISSUED_PASSES }, (_, index) =>
    index < GROUP_BUNDLE_PAID_PASSES
      ? base + (index < remainder ? 1 : 0)
      : 0,
  );
}

export function summarizeGroupBundles(orders = [], tickets = []) {
  const bundles = orders
    .filter((order) => order.isPaid)
    .flatMap((order) => (order.orderItems || []).flatMap((item) => item.bundles || []))
    .filter((bundle) => bundle.status !== "PENDING" && bundle.status !== "REFUNDED");
  const bundleGroupIds = new Set(bundles.map((bundle) => bundle.bundleGroupId));
  return {
    bundleCount: bundles.length,
    paidAdmissions: bundles.length * GROUP_BUNDLE_PAID_PASSES,
    freePasses: bundles.length,
    passesIssued: tickets.filter((ticket) => bundleGroupIds.has(ticket.bundleGroupId)).length,
    revenue: bundles.reduce((sum, bundle) => sum + Number(bundle.paidAmountCents || 0), 0) / 100,
  };
}