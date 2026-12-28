const PAYHERO_API_URL = "https://backend.payhero.co.ke/api/v2";

function getPayHeroAuth() {
  const token = process.env.PAYHERO_BASIC_AUTH_TOKEN?.trim() || process.env.BASIC_AUTH_TOKEN?.trim();
  if (token) return token.startsWith("Basic ") ? token : `Basic ${token}`;
  const username = process.env.PAYHERO_API_USERNAME?.trim() || process.env.API_USERNAME?.trim();
  const password = process.env.PAYHERO_API_PASSWORD?.trim() || process.env.API_PASSWORD?.trim();
  if (username && password) return `Basic ${Buffer.from(`${username}:${password}`).toString("base64")}`;
  return "";
}

export function getPayHeroConfig() {
  const lipwaLink = process.env.LIPWA_LINK?.trim();
  if (!lipwaLink) throw new Error("LIPWA_LINK is not configured");
  return { lipwaLink };
}

function normalizePayHeroPhone(phone) {
  const value = String(phone || "").replace(/[\s-]/g, "");
  if (/^0[17]\d{8}$/.test(value)) return `254${value.slice(1)}`;
  if (/^\+254[17]\d{8}$/.test(value)) return value.slice(1);
  if (/^254[17]\d{8}$/.test(value)) return value;
  throw new Error("Enter a valid Kenyan M-Pesa phone number.");
}

export function validatePayHeroPayment({ amount, phone }) {
  const channelId = (process.env.PAYHERO_CHANNEL_ID || process.env.PAYMENT_CHANNEL_ID)?.trim();
  const authorization = getPayHeroAuth();
  const missing = [];
  if (!channelId) missing.push("PAYMENT_CHANNEL_ID");
  if (!authorization) missing.push("BASIC_AUTH_TOKEN or PAYHERO_BASIC_AUTH_TOKEN");
  if (missing.length) throw new Error(`PayHero STK Push is not configured: ${missing.join(", ")}`);
  if (!Number.isFinite(Number(amount)) || Number(amount) < 10) throw new Error("PayHero STK Push requires an amount of at least KES 10.");
  const normalizedPhone = normalizePayHeroPhone(phone);
  return { channelId, authorization, normalizedPhone };
}

export async function initiatePayHeroPayment({ amount, phone, reference, callbackUrl, customerName }) {
  const { channelId, authorization, normalizedPhone } = validatePayHeroPayment({ amount, phone });

  const response = await fetch(`${process.env.PAYHERO_API_URL?.trim() || PAYHERO_API_URL}/payments`, {
    method: "POST",
    headers: { Authorization: authorization, "Content-Type": "application/json" },
    body: JSON.stringify({
      amount: Math.round(amount), phone_number: normalizedPhone, channel_id: Number(channelId), provider: "m-pesa",
      external_reference: reference, customer_name: customerName || undefined, callback_url: callbackUrl,
    }),
    signal: AbortSignal.timeout(15000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.success || !data.reference) {
    const providerErrors = [
      data.error_message,
      data.message,
      data.error,
      data.detail,
      ...(Array.isArray(data.errors) ? data.errors.map((item) => typeof item === "string" ? item : item?.message) : []),
      ...(Array.isArray(data.invalid_arguments) ? data.invalid_arguments.map((item) => item?.message) : []),
    ];
    const providerError = providerErrors.find((item) => typeof item === "string" && item.trim())?.trim();
    const error = new Error(providerError || `PayHero STK Push could not be started (${response.status}).`);
    error.paymentRejected = [400, 401, 403, 422].includes(response.status);
    throw error;
  }
  return data;
}

export function createPayHeroLipwaUrl({ amount, phone, reference, callbackUrl, failureUrl }) {
  const { lipwaLink } = getPayHeroConfig();
  const url = new URL(lipwaLink);
  const successUrl = new URL(callbackUrl);
  const failedRedirectUrl = new URL(failureUrl);
  successUrl.searchParams.set("reference", reference);
  failedRedirectUrl.searchParams.set("reference", reference);
  url.searchParams.set("amount", String(Math.round(amount)));
  if (phone) url.searchParams.set("phone", phone);
  url.searchParams.set("reference", reference);
  url.searchParams.set("success_url", successUrl.toString());
  url.searchParams.set("failed_url", failedRedirectUrl.toString());
  return url.toString();
}

export async function getPayHeroTransactionStatus(reference) {
  const authorization = getPayHeroAuth();
  if (!authorization) throw new Error("PayHero authentication is not configured");
  const response = await fetch(`${process.env.PAYHERO_API_URL?.trim() || PAYHERO_API_URL}/transaction-status?reference=${encodeURIComponent(reference)}`, {
    headers: { Authorization: authorization }, signal: AbortSignal.timeout(15000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.message || "PayHero status lookup failed");
    error.status = response.status;
    error.providerResponse = data;
    throw error;
  }
  return data;
}
