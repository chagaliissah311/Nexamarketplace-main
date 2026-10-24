import { z } from "zod";
import { findExternalTransactions, insertExternalTransaction } from "./external-transactions.repository.js";

const externalTransactionSchema = z.object({
  type: z.enum(["INCOME", "EXPENSE"]),
  amount: z.number().finite().positive().max(9999999999.99),
  category: z.string().trim().min(1).max(80),
  description: z.string().trim().min(1).max(200),
  counterparty: z.string().trim().max(160).optional().transform((value) => value || null),
  paymentMethod: z.enum(["CASH", "MPESA", "BANK_TRANSFER", "CARD", "OTHER"]),
  reference: z.string().trim().max(120).optional().transform((value) => value || null),
  transactionAt: z.string().datetime(),
  notes: z.string().trim().max(1000).optional().transform((value) => value || null),
}).strict();

export function listExternalTransactions() {
  return findExternalTransactions();
}

export function createExternalTransaction(data, adminId) {
  const input = externalTransactionSchema.parse(data);
  return insertExternalTransaction({
    ...input,
    transactionAt: new Date(input.transactionAt),
    createdById: adminId,
  });
}
