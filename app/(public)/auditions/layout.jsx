import { createShareMetadata } from "@/lib/shareMetadata";

export const metadata = createShareMetadata({
  title: "My auditions | NexaAfriqa",
  description: "Review your audition applications, selection status, and arrangements.",
  path: "/auditions",
  noindex: true,
});

export default function AuditionsLayout({ children }) {
  return children;
}