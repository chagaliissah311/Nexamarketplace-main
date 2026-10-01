import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const CIPHER = "aes-256-gcm";

function encryptionKey() {
  const secret = process.env.FUNDRAISING_PHONE_ENCRYPTION_KEY?.trim();
  if (!secret) throw new Error("FUNDRAISING_PHONE_ENCRYPTION_KEY is required for monthly donations");
  return createHash("sha256").update(secret).digest();
}

export function encryptRecurringPhone(phone) {
  const iv = randomBytes(12);
  const cipher = createCipheriv(CIPHER, encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(phone, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64url")}:${tag.toString("base64url")}:${encrypted.toString("base64url")}`;
}

export function decryptRecurringPhone(value) {
  const [version, ivValue, tagValue, encryptedValue] = String(value || "").split(":");
  if (version !== "v1" || !ivValue || !tagValue || !encryptedValue) throw new Error("INVALID_RECURRING_PHONE_CIPHERTEXT");
  const decipher = createDecipheriv(CIPHER, encryptionKey(), Buffer.from(ivValue, "base64url"));
  decipher.setAuthTag(Buffer.from(tagValue, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(encryptedValue, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}