import { describe, expect, it } from "vitest";
import { aggregateGroupBundleLines, allocateBundlePassPrices, getOrderItemIssuedQuantity, getOrderItemPaidQuantity, summarizeGroupBundles } from "@/modules/orders/group-bundle.js";

describe("group bundle calculations", () => {
  it.each([
    [1, 5],
    [4, 20],
    [5, 25],
  ])("counts five issued admissions per bundle record (%i bundle records)", (bundleCount, issuedCount) => {
    const bundles = Array.from({ length: bundleCount }, (_, index) => ({ id: `bundle-${index}` }));
    expect(getOrderItemIssuedQuantity({ quantity: bundleCount, bundles })).toBe(issuedCount);
  });

  it("leaves ordinary order item quantities unchanged", () => {
    expect(getOrderItemIssuedQuantity({ quantity: 3, bundles: [] })).toBe(3);
    expect(getOrderItemPaidQuantity({ quantity: 3, bundles: [] })).toBe(3);
  });

  it("counts four paid admissions and five issued admissions per bundle", () => {
    const item = { quantity: 2, bundles: [{ id: "bundle-1" }, { id: "bundle-2" }] };
    expect(getOrderItemPaidQuantity(item)).toBe(8);
    expect(getOrderItemIssuedQuantity(item)).toBe(10);
  });

  it.each([[1, 5], [4, 20], [5, 25]])("allows %i bundles and expands to %i admissions", (quantity, issuedQuantity) => {
    const [line] = aggregateGroupBundleLines([{
      eventId: "event-1",
      ticketTierId: "tier-1",
      isGroupBundle: true,
      item: { quantity },
    }]);
    expect(line.bundleCount).toBe(quantity);
    expect(line.issuedQuantity).toBe(issuedQuantity);
  });

  it("rejects six bundles whether supplied on one line or split across duplicate lines", () => {
    const line = { eventId: "event-1", ticketTierId: "tier-1", isGroupBundle: true, item: { quantity: 6 } };
    expect(() => aggregateGroupBundleLines([line])).toThrow("GROUP_BUNDLE_LIMIT_EXCEEDED");
    expect(() => aggregateGroupBundleLines([
      { ...line, item: { quantity: 3 } },
      { ...line, item: { quantity: 3 } },
    ])).toThrow("GROUP_BUNDLE_LIMIT_EXCEEDED");
  });

  it("does not combine bundles across events or tiers", () => {
    const lines = aggregateGroupBundleLines([
      { eventId: "event-1", ticketTierId: "tier-1", isGroupBundle: true, item: { quantity: 3 } },
      { eventId: "event-1", ticketTierId: "tier-2", isGroupBundle: true, item: { quantity: 3 } },
      { eventId: "event-2", ticketTierId: "tier-1", isGroupBundle: true, item: { quantity: 3 } },
    ]);
    expect(lines).toHaveLength(3);
  });

  it("allocates the canonical package amount over four paid passes and values the free pass at zero", () => {
    expect(allocateBundlePassPrices(4001)).toEqual([1001, 1000, 1000, 1000, 0]);
  });

  it("rejects invalid bundle payment amounts", () => {
    expect(() => allocateBundlePassPrices(0)).toThrow("INVALID_GROUP_BUNDLE_AMOUNT");
  });

  it("reports paid admissions, free passes, issued passes, and canonical bundle revenue", () => {
    const orders = [{ isPaid: true, orderItems: [{ bundles: [
      { bundleGroupId: "group-1", paidAmountCents: 400000, status: "ISSUED" },
      { bundleGroupId: "group-2", paidAmountCents: 400000, status: "REFUND_PENDING" },
      { bundleGroupId: "group-3", paidAmountCents: 400000, status: "REFUNDED" },
    ] }] }];
    const tickets = Array.from({ length: 10 }, (_, index) => ({ bundleGroupId: index < 5 ? "group-1" : "group-2" }));
    expect(summarizeGroupBundles(orders, tickets)).toEqual({
      bundleCount: 2,
      paidAdmissions: 8,
      freePasses: 2,
      passesIssued: 10,
      revenue: 8000,
    });
  });
});