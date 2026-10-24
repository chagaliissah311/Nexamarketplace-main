import { beforeEach, describe, expect, it, vi } from "vitest";

const { findExternalTransactions, insertExternalTransaction } = vi.hoisted(() => ({
  findExternalTransactions: vi.fn(),
  insertExternalTransaction: vi.fn(),
}));

vi.mock("./external-transactions.repository.js", () => ({
  findExternalTransactions,
  insertExternalTransaction,
}));

const { createExternalTransaction, listExternalTransactions } = await import("./external-transactions.service.js");

describe("external transactions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("validates and normalizes an admin-entered transaction", async () => {
    insertExternalTransaction.mockResolvedValue({ id: "external-1" });
    const transactionAt = "2026-10-24T12:00:00.000Z";

    await expect(createExternalTransaction({
      type: "INCOME",
      amount: 1250.5,
      category: "  Event booking ",
      description: "  Cash ticket sale ",
      counterparty: "  Customer ",
      paymentMethod: "CASH",
      reference: " REF-1 ",
      transactionAt,
      notes: "  Paid at venue ",
    }, "admin-1")).resolves.toEqual({ id: "external-1" });

    expect(insertExternalTransaction).toHaveBeenCalledWith({
      type: "INCOME",
      amount: 1250.5,
      category: "Event booking",
      description: "Cash ticket sale",
      counterparty: "Customer",
      paymentMethod: "CASH",
      reference: "REF-1",
      transactionAt: new Date(transactionAt),
      notes: "Paid at venue",
      createdById: "admin-1",
    });
  });

  it("rejects invalid values without writing to the ledger", () => {
    expect(() => createExternalTransaction({
      type: "INCOME",
      amount: -10,
      category: "Sale",
      description: "External sale",
      paymentMethod: "CASH",
      transactionAt: "2026-10-24T12:00:00.000Z",
    }, "admin-1")).toThrow();
    expect(insertExternalTransaction).not.toHaveBeenCalled();
  });

  it("returns the repository ledger result", async () => {
    const result = { transactions: [], total: 0, income: 0, expenses: 0 };
    findExternalTransactions.mockResolvedValue(result);

    await expect(listExternalTransactions()).resolves.toBe(result);
  });
});
