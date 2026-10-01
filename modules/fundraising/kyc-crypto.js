import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const CIPHER = "aes-256-gcm";

function encryptionKey() {
  const secret = process.env.FUNDRAISING_KYC_ENCRYPTION_KEY?.trim();
  if (!secret) throw new Error("FUNDRAISING_KYC_ENCRYPTION_KEY is required to process KYC submissions");
  return createHash("sha256").update(secret).digest();
}

export function encryptKycValue(value) {
  const iv = randomBytes(12);
  const cipher = createCipheriv(CIPHER, encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return `v1:${iv.toString("base64url")}:${cipher.getAuthTag().toString("base64url")}:${encrypted.toString("base64url")}`;
}

export function decryptKycValue(value) {
  const [version, ivValue, tagValue, encryptedValue] = String(value || "").split(":");
  if (version !== "v1" || !ivValue || !tagValue || !encryptedValue) throw new Error("INVALID_KYC_CIPHERTEXT");
  const decipher = createDecipheriv(CIPHER, encryptionKey(), Buffer.from(ivValue, "base64url"));
  decipher.setAuthTag(Buffer.from(tagValue, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(encryptedValue, "base64url")), decipher.final()]).toString("utf8");
}