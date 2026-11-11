import { createHmac, timingSafeEqual } from "node:crypto";

const NEXA_PAY_API_URL = "https://makamescopay.com/api/payments/stkpush";
const NEXA_PAY_STATUS_API_URL = "https://makamescopay.com/api/payments/status";

function getSecretKey() {
  const secretKey = process.env.NEXA_PAY_SECRET_KEY?.trim();
  if (!secretKey) {
    const error = new Error("NEXA_PAY_SECRET_KEY is not configured");
    error.paymentRejected = true;
    throw error;
  }
  return secretKey;
}

export function normalizeNexaPayPhone(phone) {
  const value = String(phone || "").replace(/[\s-]/g, "");
  if (/^0[17]\d{8}$/.test(value)) return `254${value.slice(1)}`;
  if (/^\+254[17]\d{8}$/.test(value)) return value.slice(1);
  if (/^254[17]\d{8}$/.test(value)) return value;
  throw new Error("Enter a valid Kenyan M-Pesa phone number.");
}

export async function initiateNexaPayStkPush({ amount, phone, accountReference, transactionDesc }) {
  if (!Number.isSafeInteger(Number(amount)) || Number(amount) < 1) {
    const error = new Error("Nexus Pay requires a whole KES amount greater than zero.");
    error.paymentRejected = true;
    throw error;
  }
  if (typeof accountReference !== "string" || !accountReference.trim()) {
    const error = new Error("A Nexus Pay account reference is required.");
    error.paymentRejected = true;
    throw error;
  }
  let normalizedPhone;
  try {
    normalizedPhone = normalizeNexaPayPhone(phone);
  } catch (error) {
    error.paymentRejected = true;
    throw error;
  }
  const response = await fetch(process.env.NEXA_PAY_API_URL?.trim() || NEXA_PAY_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-API-Key": getSecretKey(),
    },
    body: JSON.stringify({
      phoneNumber: normalizedPhone,
      amount: Number(amount),
      accountReference: accountReference.trim(),
      transactionDesc: String(transactionDesc || "NexaAfriqa payment").trim().slice(0, 100),
    }),
    signal: AbortSignal.timeout(15000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || typeof data.checkoutRequestId !== "string" || !data.checkoutRequestId.trim()) {
    const error = new Error(data.message || data.error || `Nexus Pay could not start the payment (${response.status}).`);
    error.paymentRejected = [400, 401, 403, 422].includes(response.status);
    throw error;
  }
  return { checkoutRequestId: data.checkoutRequestId.trim(), phone: normalizedPhone };
}

export async function getNexaPayPaymentStatus(checkoutRequestId) {
  if (typeof checkoutRequestId !== "string" || !checkoutRequestId.trim()) {
    throw new Error("A Nexus Pay checkout request ID is required.");
  }
  const response = await fetch(
    `${process.env.NEXA_PAY_STATUS_API_URL?.trim() || NEXA_PAY_STATUS_API_URL}/${encodeURIComponent(checkoutRequestId.trim())}`,
    {
      headers: { "X-API-Key": getSecretKey() },
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    },
  );
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(`Nexus Pay payment status could not be retrieved (${response.status}).`);
    error.status = response.status;
    throw error;
  }
  const data = payload?.data && typeof payload.data === "object" ? payload.data : payload;
  if (!data || typeof data.status !== "string") {
    throw new Error("Nexus Pay returned an invalid payment status response.");
  }
  return data;
}

export function verifyNexaPayWebhookSignature(payload, signature, secret = process.env.NEXA_PAY_WEBHOOK_SECRET) {
  if (typeof signature !== "string" || !signature.startsWith("sha256=") || !secret?.trim()) return false;
  const receivedHex = signature.slice("sha256=".length);
  if (!/^[a-f0-9]{64}$/i.test(receivedHex)) return false;
  const received = Buffer.from(receivedHex, "hex");
  const expected = createHmac("sha256", secret.trim()).update(JSON.stringify(payload)).digest();
  return received.length === expected.length && timingSafeEqual(received, expected);
}
