import { createHmac, timingSafeEqual } from "node:crypto";

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error("FUNDRAISING_TRANSFERS_NOT_CONFIGURED");
  return value;
}
function config() {
  const environment = process.env.MPESA_ENVIRONMENT || "sandbox";
  const baseUrl = ["production", "prod", "live"].includes(environment.toLowerCase()) ? "https://api.safaricom.co.ke" : "https://sandbox.safaricom.co.ke";
  const origin = new URL(required("FUNDRAISING_TRANSFER_CALLBACK_ORIGIN"));
  if (origin.protocol !== "https:") throw new Error("FUNDRAISING_CALLBACK_REQUIRES_HTTPS");
  if (required("FUNDRAISING_TRANSFER_CALLBACK_SECRET").length < 32) throw new Error("FUNDRAISING_CALLBACK_SECRET_TOO_SHORT");
  return { baseUrl, origin: origin.origin, key: required("MPESA_CONSUMER_KEY"), secret: required("MPESA_CONSUMER_SECRET"),
    initiator: required("MPESA_B2C_INITIATOR"), credential: required("MPESA_B2C_SECURITY_CREDENTIAL"), shortcode: required("MPESA_B2C_SHORTCODE") };
}
export function validateFundraisingB2cConfig() { config(); }
export function transferCallbackToken(id, kind = "result") {
  return createHmac("sha256", required("FUNDRAISING_TRANSFER_CALLBACK_SECRET")).update(`${kind}:${id}`).digest("hex");
}
export function verifyTransferCallbackToken(id, token, kind = "result") {
  const expected = Buffer.from(transferCallbackToken(id, kind));
  const received = Buffer.from(String(token || ""));
  return expected.length === received.length && timingSafeEqual(expected, received);
}
async function requestMpesa(path, payload, settings) {
  const response = await fetch(`${settings.baseUrl}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { Authorization: `Basic ${Buffer.from(`${settings.key}:${settings.secret}`).toString("base64")}` }, signal: AbortSignal.timeout(10_000),
  });
  const token = await response.json();
  if (!response.ok || !token.access_token) throw new Error("MPESA_AUTH_FAILED");
  const result = await fetch(`${settings.baseUrl}${path}`, { method: "POST",
    headers: { Authorization: `Bearer ${token.access_token}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload), signal: AbortSignal.timeout(15_000) });
  const body = await result.json();
  if (!result.ok || String(body.ResponseCode) !== "0" || !body.ConversationID) throw new Error("MPESA_TRANSFER_NOT_ACCEPTED");
  return body;
}
export function centsToKesString(cents) {
  const value = BigInt(cents);
  if (value <= 0n) throw new Error("INVALID_TRANSFER_AMOUNT");
  return `${value / 100n}.${(value % 100n).toString().padStart(2, "0")}`;
}
export async function submitFundraisingB2c({ id, phone, amountCents }) {
  const settings = config();
  if (BigInt(amountCents) % 100n !== 0n) throw new Error("MPESA_REQUIRES_WHOLE_SHILLINGS");
  const callback = `${settings.origin}/api/fundraising/transfers/${encodeURIComponent(id)}/callback`;
  return requestMpesa("/mpesa/b2c/v3/paymentrequest", {
    OriginatorConversationID: id, InitiatorName: settings.initiator, SecurityCredential: settings.credential,
    CommandID: "BusinessPayment", Amount: centsToKesString(amountCents), PartyA: settings.shortcode, PartyB: phone,
    Remarks: "Fundraising transfer", Occassion: id,
    ResultURL: `${callback}?token=${transferCallbackToken(id)}`,
    QueueTimeOutURL: `${callback}?kind=timeout&token=${transferCallbackToken(id, "timeout")}`,
  }, settings);
}

export async function queryFundraisingB2c(id) {
  const settings = config();
  const callback = `${settings.origin}/api/fundraising/transfers/${encodeURIComponent(id)}/callback`;
  return requestMpesa("/mpesa/transactionstatus/v1/query", {
    Initiator: settings.initiator, SecurityCredential: settings.credential,
    CommandID: "TransactionStatusQuery", OriginalConversationID: id,
    PartyA: settings.shortcode, IdentifierType: "4", Remarks: "Fundraising reconciliation", Occasion: id,
    ResultURL: `${callback}?kind=status&token=${transferCallbackToken(id, "status")}`,
    QueueTimeOutURL: `${callback}?kind=timeout&token=${transferCallbackToken(id, "timeout")}`,
  }, settings);
}
