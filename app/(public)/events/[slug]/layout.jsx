import { findPublishedEventBySlug } from "@/modules/entertainment/entertainment.repository.js";
import { createShareMetadata } from "@/lib/shareMetadata";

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
    image: `/api/events/share-image?slug=${encodeURIComponent(slug)}`,
    type: "article",
  });
}

export default function EventLayout({ children }) {
  return children;
}
