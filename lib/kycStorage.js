import { HeadObjectCommand, GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "node:crypto";
import { r2 } from "@/lib/r2.js";

const MAX_KYC_FILE_BYTES = 10 * 1024 * 1024;
const allowedTypesByKind = {
  id_document: new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]),
  selfie: new Set(["image/jpeg", "image/png", "image/webp"]),
  beneficiary_proof: new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]),
};

function getBucket() {
  const bucket = process.env.KYC_R2_BUCKET_NAME?.trim();
  if (!r2 || !bucket) throw new Error("Private KYC R2 storage is not configured");
  return bucket;
}

function extensionFor(contentType) {
  return ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" })[contentType];
}

function normalizeOwnerId(userId) {
  const normalized = String(userId || "").replace(/[^a-zA-Z0-9_-]/g, "");
  if (!normalized || normalized !== userId) throw new Error("INVALID_KYC_OWNER_ID");
  return normalized;
}

export async function createKycUploadUrl(userId, kind, contentType, size) {
  const types = allowedTypesByKind[kind];
  if (!types || !types.has(contentType)) throw new Error("INVALID_KYC_FILE_TYPE");
  if (!Number.isSafeInteger(size) || size <= 0 || size > MAX_KYC_FILE_BYTES) throw new Error("INVALID_KYC_FILE_SIZE");
  const ownerId = normalizeOwnerId(userId);
  const key = `fundraising-kyc/${ownerId}/${kind}/${randomUUID()}.${extensionFor(contentType)}`;
  const uploadUrl = await getSignedUrl(r2, new PutObjectCommand({
    Bucket: getBucket(), Key: key, ContentType: contentType, ContentLength: size,
    Metadata: { owner: ownerId, documentkind: kind },
  }), { expiresIn: 300 });
  return {
    uploadUrl,
    storageKey: key,
    contentType,
    size,
    requiredHeaders: { "Content-Type": contentType, "x-amz-meta-owner": ownerId, "x-amz-meta-documentkind": kind },
  };
}

export async function verifyKycUpload(userId, storageKey, kind) {
  const ownerId = normalizeOwnerId(userId);
  if (typeof storageKey !== "string" || !storageKey.startsWith(`fundraising-kyc/${ownerId}/${kind}/`) || storageKey.includes("..")) {
    throw new Error("INVALID_KYC_FILE_OWNERSHIP");
  }
  const file = await r2.send(new HeadObjectCommand({ Bucket: getBucket(), Key: storageKey }));
  const allowedTypes = allowedTypesByKind[kind];
  if (!allowedTypes?.has(file.ContentType) || !Number.isSafeInteger(file.ContentLength) || file.ContentLength <= 0 || file.ContentLength > MAX_KYC_FILE_BYTES) {
    throw new Error("INVALID_KYC_UPLOADED_FILE");
  }
  if (file.Metadata?.owner !== ownerId || file.Metadata?.documentkind !== kind) throw new Error("INVALID_KYC_FILE_OWNERSHIP");
  return { storageKey, contentType: file.ContentType, size: file.ContentLength };
}

export async function signKycDocumentDownload(storageKey, fileName) {
  if (typeof storageKey !== "string" || !storageKey.startsWith("fundraising-kyc/") || storageKey.includes("..")) throw new Error("INVALID_KYC_STORAGE_KEY");
  return getSignedUrl(r2, new GetObjectCommand({
    Bucket: getBucket(),
    Key: storageKey,
    ResponseContentDisposition: `attachment; filename="${String(fileName || "kyc-document").replace(/[^a-zA-Z0-9._-]/g, "-")}"`,
    ResponseCacheControl: "private, no-store",
  }), { expiresIn: 180 });
}

export const KYC_MAX_FILE_BYTES = MAX_KYC_FILE_BYTES;