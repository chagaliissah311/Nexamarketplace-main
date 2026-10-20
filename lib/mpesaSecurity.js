import crypto from "crypto";
import logger from "./logger";

const log = logger.child({ module: "mpesaSecurity" });

const INVALID_CALLBACK_SECRET = "replace_with_strong_random_32_char_value_using_openssl_rand";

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
  const allowlist = (process.env.MPESA_IP_ALLOWLIST || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (allowlist.length === 0) return process.env.NODE_ENV !== "production";
  if (!ip) return false;
  return allowlist.some((cidr) => ipInCidr(ip, cidr));
}

export function getMpesaCallbackConfigIssue(env = process.env) {
  if (env.NODE_ENV !== "production") return null;
  if (!env.MPESA_IP_ALLOWLIST?.split(",").some((entry) => entry.trim())) return "MPESA_IP_ALLOWLIST is required in production";
  const secret = env.MPESA_CALLBACK_SECRET?.trim();
  if (!secret || secret === INVALID_CALLBACK_SECRET) return "MPESA_CALLBACK_SECRET is required in production";
  return null;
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
