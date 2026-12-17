import { createHmac, timingSafeEqual } from "node:crypto";

export const CONTESTANT_REFERRAL_COOKIE = "contestant_referral";
export const CONTESTANT_REFERRAL_TTL_SECONDS = 30 * 24 * 60 * 60;

function getSigningSecret() {
  const secret = process.env.CONTESTANT_ATTRIBUTION_SECRET ||
    process.env.AMBASSADOR_ATTRIBUTION_SECRET ||
    process.env.SIGNING_SECRET ||
    process.env.CLERK_SECRET_KEY;
  if (!secret) throw new Error("Contestant attribution signing secret is not configured");
  return secret;
}

function normalizeCode(value) {
  const code = String(value || "").trim().toUpperCase();
  return /^[A-Z0-9_-]{3,32}$/.test(code) ? code : "";
}

function createSignature(payload, secret) {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function hashContestantReferralRequestValue(value, secret = getSigningSecret()) {
  return createHmac("sha256", secret).update(String(value || "")).digest("hex");
}

export function signContestantReferral({ contestantId, code, eventId, now = Date.now(), secret = getSigningSecret() }) {
  const normalizedCode = normalizeCode(code);
  if (!contestantId || !eventId || !normalizedCode) throw new Error("Invalid contestant referral payload");
  const payload = Buffer.from(JSON.stringify({
    version: 1,
    contestantId: String(contestantId),
    code: normalizedCode,
    eventId: String(eventId),
    expiresAt: now + CONTESTANT_REFERRAL_TTL_SECONDS * 1000,
  })).toString("base64url");
  return `${payload}.${createSignature(payload, secret)}`;
}

export function verifyContestantReferral(token, { now = Date.now(), secret } = {}) {
  if (typeof token !== "string" || token.length > 2048) return null;
  const signingSecret = secret || process.env.CONTESTANT_ATTRIBUTION_SECRET ||
    process.env.AMBASSADOR_ATTRIBUTION_SECRET || process.env.SIGNING_SECRET || process.env.CLERK_SECRET_KEY;
  if (!signingSecret) return null;

  const [payload, signature, ...extra] = token.split(".");
  if (!payload || !signature || extra.length) return null;
  const expected = Buffer.from(createSignature(payload, signingSecret));
  const received = Buffer.from(signature);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) return null;

  try {
    const value = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    const code = normalizeCode(value?.code);
    if (value?.version !== 1 || !value.contestantId || !value.eventId || !code ||
      !Number.isSafeInteger(value.expiresAt) || value.expiresAt <= now) return null;
    return {
      contestantId: String(value.contestantId),
      code,
      eventId: String(value.eventId),
      expiresAt: value.expiresAt,
    };
  } catch {
    return null;
  }
}
