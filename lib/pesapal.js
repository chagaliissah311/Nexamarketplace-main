import logger from "@/lib/logger";

const log = logger.child({ module: "pesapal" });

function getConfig() {
  const consumerKey = process.env.PESAPAL_CONSUMER_KEY?.trim();
  const consumerSecret = process.env.PESAPAL_CONSUMER_SECRET?.trim();
  const ipnId = process.env.PESAPAL_IPN_ID?.trim();
  if (!consumerKey || !consumerSecret || !ipnId) {
    throw new Error("Pesapal credentials or PESAPAL_IPN_ID are not configured");
  }

  const environment = (process.env.PESAPAL_ENVIRONMENT || "sandbox").trim().toLowerCase();
  const baseUrl = environment === "production" || environment === "live"
    ? "https://pay.pesapal.com/v3"
    : "https://cybqa.pesapal.com/pesapalv3";
  return { consumerKey, consumerSecret, ipnId, baseUrl };
}

async function requestJson(url, options) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(15000) });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const rawCode = body.error_code || body.error?.code || body.status;
    const providerCode = typeof rawCode === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(rawCode) ? rawCode : undefined;
    log.error({ status: response.status, providerCode }, "Pesapal request failed");
    throw new Error(`Pesapal request failed with status ${response.status}`);
  }
  return body;
}

export function normalizePesapalBillingAddress({ email = "", phone = "" } = {}) {
  const normalizedEmail = typeof email === "string" ? email.trim() : "";
  const normalizedPhone = typeof phone === "string" ? phone.trim() : "";

  const billingAddress = {};
  if (normalizedEmail) billingAddress.email_address = normalizedEmail;
  if (normalizedPhone) billingAddress.phone_number = normalizedPhone;

  if (!Object.keys(billingAddress).length) {
    throw new Error("Provide an email or phone number to continue with Pesapal checkout");
  }

  return billingAddress;
}

export async function getPesapalToken() {
  const { consumerKey, consumerSecret, baseUrl } = getConfig();
  const body = await requestJson(`${baseUrl}/api/Auth/RequestToken`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ consumer_key: consumerKey, consumer_secret: consumerSecret }),
  });
  if (!body.token) throw new Error("Pesapal did not return an access token");
  return { token: body.token, baseUrl };
}

export async function submitPesapalOrder(payload) {
  const { token, baseUrl } = await getPesapalToken();
  return requestJson(`${baseUrl}/api/Transactions/SubmitOrderRequest`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function getPesapalTransactionStatus(orderTrackingId) {
  if (!orderTrackingId) throw new Error("Pesapal tracking ID is required");
  const { token, baseUrl } = await getPesapalToken();
  return requestJson(`${baseUrl}/api/Transactions/GetTransactionStatus?orderTrackingId=${encodeURIComponent(orderTrackingId)}`, {
    method: "GET",
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
  });
}

export function getPesapalConfig() {
  return getConfig();
}
