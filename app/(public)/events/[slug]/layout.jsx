import { findPublishedEventBySlug } from "@/modules/entertainment/entertainment.repository.js";
import { createShareMetadata } from "@/lib/shareMetadata";

function getTrustedEventImage(event) {
  const image = event.heroImage || event.product?.images?.[0];
  if (typeof image !== "string") return undefined;

  try {
    const url = new URL(image);
    return url.protocol === "https:" && url.hostname === "ik.imagekit.io" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const event = await findPublishedEventBySlug(slug);
  const path = `/events/${encodeURIComponent(slug)}`;

  if (!event) {
    return createShareMetadata({
      title: "Event not found | NexaAfriqa",
      description: "This event is unavailable.",
      path,
    });
  }

  return createShareMetadata({
    title: `${event.title} | NexaAfriqa Events`,
    description: event.description || `Discover ${event.title} on NexaAfriqa.`,
    path,
    image: getTrustedEventImage(event),
    type: "article",
  });
}

export default function EventLayout({ children }) {
  return children;
}
