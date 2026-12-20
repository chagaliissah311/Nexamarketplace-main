import { createShareMetadata } from "@/lib/shareMetadata";

export const metadata = createShareMetadata({
  title: "Creator subscription plans | NexaAfriqa",
  description: "Explore recurring plans that help you support your favorite creators across Kenya.",
  path: "/pricing",
});

export default function PricingLayout({ children }) {
  return children;
}