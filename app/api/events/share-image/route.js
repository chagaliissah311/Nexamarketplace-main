import { createElement } from "react";
import { ImageResponse } from "next/og";
import EventShareCard from "@/components/EventShareCard";
import { findPublishedEventBySlug } from "@/modules/entertainment/entertainment.repository.js";

const size = { width: 1200, height: 630 };
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function getEventImageData(imageUrl) {
  if (!imageUrl) return null;

  try {
    const image = new URL(imageUrl);
    if (image.protocol !== "https:" || image.hostname !== "ik.imagekit.io") return null;

    const response = await fetch(image, {
      headers: { Accept: "image/jpeg,image/png,image/webp" },
      signal: AbortSignal.timeout(5000),
    });
    const contentType = response.headers.get("content-type")?.split(";")[0];
    const contentLength = Number(response.headers.get("content-length") || 0);
    if (!response.ok || !["image/jpeg", "image/png", "image/webp"].includes(contentType) || contentLength > MAX_IMAGE_BYTES) return null;

    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > MAX_IMAGE_BYTES) return null;
    return `data:${contentType};base64,${bytes.toString("base64")}`;
  } catch {
    return null;
  }
}

export async function GET(request) {
  const slug = new URL(request.url).searchParams.get("slug")?.trim();
  if (!slug || slug.length > 160) return new Response("Not found", { status: 404 });

  const event = await findPublishedEventBySlug(slug);
  if (!event) return new Response("Not found", { status: 404 });

  const imageData = await getEventImageData(event.heroImage || event.product?.images?.[0]);
  const eventDate = new Intl.DateTimeFormat("en-KE", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Africa/Nairobi",
  }).format(new Date(event.startsAt));
  const title = String(event.title || "NexaAfriqa event").slice(0, 100);
  const venue = String(event.venue || "Venue to be confirmed").slice(0, 100);
  const description = String(event.description || "Discover this event on NexaAfriqa.").replace(/\s+/g, " ").trim().slice(0, 150);

  return new ImageResponse(
    createElement(EventShareCard, { imageData, title, venue, eventDate, description }),
    {
      ...size,
      headers: { "Cache-Control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400" },
    },
  );
}
