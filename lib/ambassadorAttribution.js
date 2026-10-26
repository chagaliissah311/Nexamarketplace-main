import { createHmac, timingSafeEqual } from "node:crypto";

export const AMBASSADOR_REFERRAL_COOKIE = "ambassador_referral";
export const AMBASSADOR_REFERRAL_TTL_SECONDS = 30 * 24 * 60 * 60;

function getSigningSecret() {
  const secret = process.env.AMBASSADOR_ATTRIBUTION_SECRET ||
    process.env.SIGNING_SECRET ||
    process.env.CLERK_SECRET_KEY;
  if (!secret) throw new Error("Ambassador attribution signing secret is not configured");
  return secret;
}

export function normalizeAmbassadorCode(value) {
  const code = String(value || "").trim().toUpperCase();
  return /^[A-Z0-9_-]{3,32}$/.test(code) ? code : "";
}

function createSignature(payload, secret) {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function signAmbassadorReferral({ code, eventId, now = Date.now(), secret = getSigningSecret() }) {
  const normalizedCode = normalizeAmbassadorCode(code);
  if (!normalizedCode || typeof eventId !== "string" || !eventId.trim()) {
    throw new Error("Invalid ambassador referral payload");
  }
  const payload = Buffer.from(JSON.stringify({
    version: 1,
    code: normalizedCode,
    eventId: eventId.trim(),
    expiresAt: now + AMBASSADOR_REFERRAL_TTL_SECONDS * 1000,
  })).toString("base64url");
  return `${payload}.${createSignature(payload, secret)}`;
}

export function verifyAmbassadorReferral(token, { now = Date.now(), secret } = {}) {
  if (typeof token !== "string" || token.length > 2048) return null;
  const signingSecret = secret ||
    process.env.AMBASSADOR_ATTRIBUTION_SECRET ||
    process.env.SIGNING_SECRET ||
    process.env.CLERK_SECRET_KEY;
  if (!signingSecret) return null;
  const [payload, signature, ...extra] = token.split(".");
  if (!payload || !signature || extra.length) return null;

  const expected = Buffer.from(createSignature(payload, signingSecret));
  const received = Buffer.from(signature);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) return null;

  try {
    const value = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    const code = normalizeAmbassadorCode(value?.code);
    if (value?.version !== 1 || !code || typeof value.eventId !== "string" ||
      !value.eventId || !Number.isSafeInteger(value.expiresAt) || value.expiresAt <= now) {
      return null;
    }
    return { code, eventId: value.eventId, expiresAt: value.expiresAt };
  } catch {
    return null;
  }
}

export function isSelfReferral({ ambassadorUserId, ambassadorEmail, ambassadorPhone, buyerUserId, buyerEmails = [], buyerPhones = [] }) {
  if (ambassadorUserId && ambassadorUserId === buyerUserId) return true;

  const email = (value) => String(value || "").trim().toLowerCase();
  const normalizePhone = (value) => {
    let digits = String(value || "").replace(/\D/g, "");
    if (digits.startsWith("00")) digits = digits.slice(2);
    if (digits.startsWith("0")) digits = `254${digits.slice(1)}`;
    else if (digits.length === 9 && /^[17]/.test(digits)) digits = `254${digits}`;
    return digits;
  };

  const ambassadorEmailValue = email(ambassadorEmail);
  if (ambassadorEmailValue && buyerEmails.some((candidate) => email(candidate) === ambassadorEmailValue)) return true;

  const ambassadorPhoneValue = normalizePhone(ambassadorPhone);
  return Boolean(ambassadorPhoneValue && buyerPhones.some((candidate) => normalizePhone(candidate) === ambassadorPhoneValue));
}

export function chooseAmbassadorAttribution({ promoCandidate, linkCandidate }) {
  // A valid entered promo code overrides the most recent valid referral link.
  if (promoCandidate?.eligible && !promoCandidate.selfReferral) {
    return { ...promoCandidate, source: "PROMO_CODE" };
  }
  if (linkCandidate?.eligible && !linkCandidate.selfReferral) {
    return { ...linkCandidate, source: "LINK" };
  }
  return null;
}

export function hashReferralRequestValue(value, secret = getSigningSecret()) {
  return createHmac("sha256", secret).update(String(value || "")).digest("hex");
}
