import { z } from "zod";
import { decryptKycValue } from "./kyc-crypto.js";
import { findTransfer, completeTransfer } from "./finance.repository.js";
import { normalizeKenyanMpesaPhone } from "@/lib/mpesaStkPush";

const resultSchema = z.object({ Result: z.object({
  ResultCode: z.union([z.string().regex(/^\d+$/), z.number().int().nonnegative()]),
  OriginatorConversationID: z.string().min(1), ConversationID: z.string().min(1),
  TransactionID: z.string().optional(),
  ResultParameters: z.object({ ResultParameter: z.array(z.object({ Key: z.string(), Value: z.union([z.string(), z.number()]).optional() })) }).optional(),
}) });

export function providerAmountCents(value) {
  const text = String(value ?? "");
  if (!/^\d+(\.\d{1,2})?$/.test(text)) throw new Error("INVALID_PROVIDER_AMOUNT");
  const [whole, fraction = ""] = text.split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
}

export async function settleFundraisingTransfer(id, body, kind = "result") {
  const { Result: result } = resultSchema.parse(body);
  const transfer = await findTransfer(id);
  if (!transfer || transfer.paymentProvider !== "mpesa") throw new Error("TRANSFER_NOT_FOUND");
  if (kind === "status") {
    const fields = Object.fromEntries((result.ResultParameters?.ResultParameter || []).map(({ Key, Value }) => [Key, Value]));
    // A query failure is not a payment failure and must never release funds.
    if (String(result.ResultCode) !== "0") return { status: transfer.status, queryFailed: true };
    if (fields.OriginatorConversationID !== id) throw new Error("TRANSFER_REFERENCE_MISMATCH");
    if (transfer.providerConversationId && fields.ConversationID !== transfer.providerConversationId) throw new Error("TRANSFER_CONVERSATION_MISMATCH");
    const status = String(fields.TransactionStatus || "").toLowerCase();
    if (["cancelled", "declined", "expired"].includes(status)) return completeTransfer(id, { success: false, code: status.toUpperCase() });
    if (status !== "completed") return { status: transfer.status };
    if (providerAmountCents(fields.Amount) !== transfer.amountCents) throw new Error("TRANSFER_AMOUNT_MISMATCH");
    const receiver = String(fields.CreditPartyName || fields.ReceiverPartyPublicName || "").split(" - ")[0].trim();
    if (normalizeKenyanMpesaPhone(receiver) !== normalizeKenyanMpesaPhone(decryptKycValue(transfer.recipientEncrypted))) throw new Error("TRANSFER_RECIPIENT_MISMATCH");
    if (!fields.ReceiptNo) throw new Error("TRANSFER_RECEIPT_REQUIRED");
    return completeTransfer(id, { success: true, receipt: String(fields.ReceiptNo) });
  }
  if (result.OriginatorConversationID !== id) throw new Error("TRANSFER_REFERENCE_MISMATCH");
  if (transfer.providerConversationId && transfer.providerConversationId !== result.ConversationID) throw new Error("TRANSFER_CONVERSATION_MISMATCH");
  const success = String(result.ResultCode) === "0";
  const fields = Object.fromEntries((result.ResultParameters?.ResultParameter || []).map(({ Key, Value }) => [Key, Value]));
  let receipt;
  if (success) {
    if (providerAmountCents(fields.TransactionAmount) !== transfer.amountCents) throw new Error("TRANSFER_AMOUNT_MISMATCH");
    if (transfer.kind === "payout" || transfer.kind === "refund") {
      const receiver = String(fields.ReceiverPartyPublicName || "").split(" - ")[0].trim();
      if (normalizeKenyanMpesaPhone(receiver) !== normalizeKenyanMpesaPhone(decryptKycValue(transfer.recipientEncrypted))) throw new Error("TRANSFER_RECIPIENT_MISMATCH");
    }
    receipt = String(fields.TransactionReceipt || result.TransactionID || "");
    if (!receipt || receipt.length > 128) throw new Error("TRANSFER_RECEIPT_REQUIRED");
  }
  return completeTransfer(id, { success, receipt, code: String(result.ResultCode) });
}
