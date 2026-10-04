import { S3Client, PutObjectCommand, DeleteObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import logger from "./logger.js";

const accessKeyId = process.env.R2_ACCESS_KEY_ID;
const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
const bucket = process.env.R2_BUCKET_NAME;
const endpoint = process.env.R2_ENDPOINT || (process.env.R2_ACCOUNT_ID ? `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com` : undefined);
const publicUrl = process.env.R2_PUBLIC_URL;

export const resolveR2Region = (value) => {
  const normalized = (value ?? "").trim();
  if (!normalized || normalized.toLowerCase() === "auto") {
    return "auto";
  }

  return normalized;
};

const region = resolveR2Region(process.env.R2_REGION);

const isConfigured = Boolean(accessKeyId && secretAccessKey && bucket && endpoint);

const client = isConfigured
  ? new S3Client({
      region,
      endpoint,
      credentials: { accessKeyId, secretAccessKey },
      forcePathStyle: true,
      requestChecksumCalculation: "WHEN_REQUIRED",
    })
  : null;

export const r2 = client;

const normalizeUrl = (rawUrl) => rawUrl.replace(/\/+$/, "");

const ensureConfigured = () => {
  if (!client) {
    throw new Error(
      "Cloudflare R2 is not configured. Set R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME, and R2_ENDPOINT."
    );
  }
};

export const isR2FileId = (fileId) => typeof fileId === "string" && fileId.startsWith("r2:");
export const parseR2FileId = (fileId) => (isR2FileId(fileId) ? fileId.slice(3) : fileId);

export const buildR2PublicUrl = (key) => {
  if (!endpoint || !bucket) {
    throw new Error("Cloudflare R2 endpoint or bucket is not configured.");
  }
  const base = publicUrl ? normalizeUrl(publicUrl) : normalizeUrl(`${endpoint}/${bucket}`);
  return `${base}/${key}`;
};

export const uploadPdfToR2 = async (buffer, key, contentType = "application/pdf") => {
  ensureConfigured();
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: buffer,
      ContentType: contentType,
    })
  );
  return buildR2PublicUrl(key);
};

export const uploadFileToR2 = async (buffer, key, contentType) => {
  ensureConfigured();
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: buffer,
      ContentType: contentType,
    })
  );
  return buildR2PublicUrl(key);
};

export const signR2FileDownload = async (key, fileName = "audition-video") => {
  ensureConfigured();
  return getSignedUrl(r2, new GetObjectCommand({
    Bucket: bucket,
    Key: key,
    ResponseContentDisposition: `inline; filename="${String(fileName).replace(/[^a-zA-Z0-9._-]/g, "-")}"`,
    ResponseCacheControl: "private, no-store",
  }), { expiresIn: 300 });
};

export const ticketPdfKey = (ticketId) => `tickets/${String(ticketId).replace(/[^a-zA-Z0-9_-]/g, "")}.pdf`;

export async function downloadPdfFromR2(key) {
  ensureConfigured();
  const response = await client.send(
    new GetObjectCommand({
      Bucket: bucket,
      Key: key,
    })
  );
  const chunks = [];
  for await (const chunk of response.Body) {
    chunks.push(chunk);
  }
  const body = Buffer.concat(chunks);
  const contentType = response.ContentType || "application/pdf";
  const contentLength = response.ContentLength || body.length;

  if (body.length >= 5 && body.toString("utf8", 0, 5) !== "%PDF-") {
    logger.warn({ key, contentType, length: body.length, preview: body.slice(0, 200).toString("hex") }, "Downloaded R2 object does not look like a PDF");
  }

  return {
    body,
    contentType,
    contentLength,
  };
}

export const deleteR2Object = async (key) => {
  if (!client) return;
  try {
    await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
  } catch (error) {
    logger.warn({ err: error, key }, "Failed to delete R2 object");
  }
};

export const r2UrlToKey = (url) => {
  if (!url || typeof url !== "string") return null;
  const normalizedUrl = normalizeUrl(url);
  const prefixes = [];
  if (endpoint && bucket) prefixes.push(normalizeUrl(`${endpoint}/${bucket}`));
  if (publicUrl) prefixes.push(normalizeUrl(publicUrl));

  for (const prefix of prefixes) {
    if (normalizedUrl.startsWith(`${prefix}/`)) {
      const key = normalizedUrl.slice(prefix.length + 1);
      if (bucket && key.startsWith(`${bucket}/`)) {
        return key.slice(bucket.length + 1);
      }
      return key;
    }
  }
  return null;
};
