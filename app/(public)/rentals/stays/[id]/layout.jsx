import { getStayDetailAvailability } from "@/modules/stays";
import { createShareMetadata } from "@/lib/shareMetadata";

export async function generateMetadata({ params }) {
  const { id } = await params;
  const stay = await getStayDetailAvailability(id);
  const path = `/rentals/stays/${encodeURIComponent(id)}`;

  if (!stay) {
    return createShareMetadata({
      title: "Stay not found | NexaAfriqa",
      description: "This stay listing is unavailable.",
      path,
    });
  }

  const product = stay.product;
  return createShareMetadata({
    title: `${product.name} | NexaAfriqa Stays`,
    description: product.description || `Explore ${product.name}, a place to stay in Kenya.`,
    path,
    image: Array.isArray(product.images) ? product.images[0] : undefined,
  });
}

export default function StayLayout({ children }) {
  return children;
}
