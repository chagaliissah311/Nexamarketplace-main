import { createHash } from "node:crypto";
import { HeadObjectCommand, GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { r2 } from "./r2.js";

function privateBucket() {
  // The existing R2 bucket can be used when it is private; an override is optional.
  const bucket = process.env.R2_TICKET_BUCKET_NAME?.trim() || process.env.R2_BUCKET_NAME?.trim();
  if (!r2 || !bucket) {
    throw new Error("Configure R2 credentials and a private R2_BUCKET_NAME or R2_TICKET_BUCKET_NAME for tickets");
  }
  return bucket;
}

// Holder, tier and seating corrections must invalidate previously rendered PDFs.
export function privateTicketPdfKey(ticket) {
  const version = createHash("sha256").update(JSON.stringify([
    ticket.userId, ticket.attendeeName, ticket.attendeeEmail, ticket.transferredAt,
    ticket.tierId, ticket.tier?.name, ticket.seatLabel,
  ])).digest("hex").slice(0, 24);
  return `tickets/${ticket.id}/${version}.pdf`;
}

export async function ticketPdfExists(key) {
  const Bucket = privateBucket();
  try {
    await r2.send(new HeadObjectCommand({ Bucket, Key: key }));
    return true;
  } catch (error) {
    // Outages and permission failures must never be treated as cache misses.
    if (["NotFound", "NoSuchKey"].includes(error.name)) return false;
    throw error;
  }
}

export async function storeTicketPdf(key, bytes) {
  const Bucket = privateBucket();
  await r2.send(new PutObjectCommand({
    Bucket, Key: key, Body: bytes,
    ContentType: "application/pdf", CacheControl: "private, no-store",
  }));
}

export async function signTicketDownload(key, ticketCode) {
  const command = new GetObjectCommand({
    Bucket: privateBucket(), Key: key,
    ResponseContentDisposition: `attachment; filename="NexaAfriqa-${String(ticketCode).replace(/[^a-zA-Z0-9_-]/g, "")}.pdf"`,
    ResponseCacheControl: "private, no-store",
  });
  return getSignedUrl(r2, command, { expiresIn: 60 });
}
