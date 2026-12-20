import { createShareMetadata } from "@/lib/shareMetadata";

export const metadata = createShareMetadata({
  title: "Vote for your favorite nominees | NexaAfriqa",
  description: "Discover active polls and support your favorite nominees in Kenya's community competitions.",
  path: "/votes",
});

export default function VotesLayout({ children }) {
  return children;
}