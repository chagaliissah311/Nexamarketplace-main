import { createShareMetadata } from "@/lib/shareMetadata";

export const metadata = createShareMetadata({
  title: "Events in Kenya | NexaAfriqa",
  description: "Discover verified events across Kenya, check ticket availability, and book securely.",
  path: "/events",
});

export default function EventsLayout({ children }) {
  return children;
}
