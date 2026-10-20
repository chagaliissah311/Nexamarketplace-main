import logger from "@/lib/logger";

const log = logger.child({ module: "mpesaStkQuery" });

function timestampInEAT(date = new Date()) {
  const eat = new Date(date.getTime() + 3 * 60 * 60 * 1000);
  return `${eat.getUTCFullYear()}${String(eat.getUTCMonth() + 1).padStart(2, "0")}${String(eat.getUTCDate()).padStart(2, "0")}${String(eat.getUTCHours()).padStart(2, "0")}${String(eat.getUTCMinutes()).padStart(2, "0")}${String(eat.getUTCSeconds()).padStart(2, "0")}`;
}

function getConfig() {
  const shortcode = process.env.MPESA_SHORTCODE?.trim();
  const passkey = process.env.MPESA_PASSKEY?.trim();
  const consumerKey = process.env.MPESA_CONSUMER_KEY?.trim();
  const consumerSecret = process.env.MPESA_CONSUMER_SECRET?.trim();
  if (!shortcode || !passkey || !consumerKey || !consumerSecret) {
    throw new Error("M-Pesa STK query credentials are not configured");
  }
  const environment = process.env.MPESA_ENVIRONMENT?.trim().toLowerCase();
  const baseUrl = ["production", "prod", "live"].includes(environment)
    ? "https://api.safaricom.co.ke"
    : "https://sandbox.safaricom.co.ke";
  return { shortcode, passkey, consumerKey, consumerSecret, baseUrl };
}

async function fetchJson(url, options) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    const body = await response.json().catch(() => null);
    if (!response.ok || !body) {
      throw new Error(`M-Pesa request failed with status ${response.status}`);
    }
    return body;
  } finally {
    clearTimeout(timeout);
  }
}

// Confirms the final state with M-Pesa; never trust an unsigned callback by itself.
export async function verifyStkPayment(checkoutRequestId) {
  if (!checkoutRequestId || typeof checkoutRequestId !== "string") {
    return { verified: false, reason: "Missing checkout request ID" };
  }
  const { shortcode, passkey, consumerKey, consumerSecret, baseUrl } = getConfig();
  const token = await fetchJson(`${baseUrl}/oauth/v1/generate?grant_type=client_credentials`, {
    method: "GET",
    headers: { Authorization: `Basic ${Buffer.from(`${consumerKey}:${consumerSecret}`).toString("base64")}` },
  });
  if (!token.access_token) throw new Error("M-Pesa token response did not include an access token");

  const timestamp = timestampInEAT();
  const result = await fetchJson(`${baseUrl}/mpesa/stkpushquery/v1/query`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token.access_token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      BusinessShortCode: shortcode,
      Password: Buffer.from(`${shortcode}${passkey}${timestamp}`).toString("base64"),
      Timestamp: timestamp,
      CheckoutRequestID: checkoutRequestId,
    }),
  });

  const statusCode = result.ResultCode ?? result.resultCode;
  const verified = String(result.CheckoutRequestID || "") === checkoutRequestId && String(statusCode) === "0";
  const amountItem = result.CallbackMetadata?.Item?.find((item) => item.Name === "Amount")?.Value;
  const rawAmount = result.Amount ?? result.amount ?? result.TransactionAmount ?? result.transactionAmount ?? amountItem;
  const amount = rawAmount == null || !Number.isFinite(Number(rawAmount)) ? null : Number(rawAmount);
  const status = verified ? "PAID" : statusCode != null && String(statusCode) !== "0" ? "FAILED" : "PENDING";
  if (!verified) {
    log.warn({ checkoutRequestId, resultCode: result.ResultCode, responseCode: result.ResponseCode }, "STK query did not confirm payment");
  }
  return { verified, status, amount, result };
}
