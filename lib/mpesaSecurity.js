import crypto from "crypto";
import logger from "./logger";

const log = logger.child({ module: "mpesaSecurity" });

const MPESA_IP_ALLOWLIST = new Set(
  (process.env.MPESA_IP_ALLOWLIST || "196.201.214.0/24,196.201.215.0/24,196.201.216.0/24")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
);

const MAX_CALLBACK_AGE_MS = 5 * 60 * 1000;

function ipInCidr(ip, cidr) {
  const [range, bitsStr] = cidr.split("/");
  const bits = parseInt(bitsStr || "32", 10);
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
  const ipNum = ip.split(".").reduce((acc, oct) => (acc << 8) + (parseInt(oct, 10) & 0xff), 0) >>> 0;
  const rangeNum = range.split(".").reduce((acc, oct) => (acc << 8) + (parseInt(oct, 10) & 0xff), 0) >>> 0;
  return (ipNum & mask) === (rangeNum & mask);
}

export function isMpesaIpAllowed(ip) {
  if (!ip || MPESA_IP_ALLOWLIST.size === 0) return true;
  return Array.from(MPESA_IP_ALLOWLIST).some((cidr) => ipInCidr(ip, cidr));
}

export function verifyMpesaToken(requestBody, signature, secret) {
  if (!secret) {
    log.error({}, "MPESA_CALLBACK_SECRET is not configured");
    return false;
  }
  if (!signature) return false;
  const bodyString = typeof requestBody === "string" ? requestBody : JSON.stringify(requestBody);
  const expectedSignature = crypto.createHmac("sha256", secret).update(bodyString).digest("hex");
  const signatureBuffer = Buffer.from(signature.trim().toLowerCase(), "utf8");
  const expectedBuffer = Buffer.from(expectedSignature.toLowerCase(), "utf8");
  if (signatureBuffer.length !== expectedBuffer.length) return false;
  return crypto.timingSafeEqual(signatureBuffer, expectedBuffer);
}

export function extractClientIp(request) {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") || "unknown";
}

export function validateCallbackTimestamp(callbackData) {
  const timestamp = callbackData?.Timestamp || callbackData?.Body?.stkCallback?.Timestamp;
  if (!timestamp) {
    return { valid: true, skipped: true };
  }
  const callbackTime = new Date(timestamp);
  if (Number.isNaN(callbackTime.getTime())) {
    return { valid: true, skipped: true };
  }
  const ageMs = Date.now() - callbackTime.getTime();
  if (ageMs < -MAX_CALLBACK_AGE_MS) {
    return { valid: false, reason: "Callback timestamp is in the future" };
  }
  if (ageMs > MAX_CALLBACK_AGE_MS) {
    return { valid: false, reason: `Callback is too old: ${Math.round(ageMs / 1000)}s` };
  }
  return { valid: true, ageMs };
}

export function sanitizeCallbackData(data) {
  const allowed = ["Body", "ResultCode", "ResultDesc", "CheckoutRequestID", "MerchantRequestID", "CallbackMetadata"];
  const sanitized = {};
  for (const key of allowed) {
    if (data && Object.prototype.hasOwnProperty.call(data, key)) {
      sanitized[key] = data[key];
    }
  }
  return sanitized;
}
