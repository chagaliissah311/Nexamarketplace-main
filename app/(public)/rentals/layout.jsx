import { createShareMetadata } from "@/lib/shareMetadata";

export const metadata = createShareMetadata({
  title: "Rentals and stays in Kenya | NexaAfriqa",
  description: "Explore local rental homes and stays, compare details, and book with confidence.",
  path: "/rentals",
});

export default function RentalsLayout({ children }) {
  return children;
}
