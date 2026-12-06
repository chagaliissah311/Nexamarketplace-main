import { getProductWithDetails } from "@/lib/queries";
import { createShareMetadata } from "@/lib/shareMetadata";

export async function generateMetadata({ params }) {
  const { productId } = await params;
  const product = await getProductWithDetails(productId);
  const path = `/product/${encodeURIComponent(productId)}`;

  if (!product) {
    return createShareMetadata({
      title: "Listing not found | NexaAfriqa",
      description: "This product or service listing is unavailable.",
      path,
    });
  }

  return createShareMetadata({
    title: `${product.name} | NexaAfriqa`,
    description: product.description || `Discover ${product.name} from ${product.store?.name || "a trusted seller"} on NexaAfriqa.`,
    path,
    image: Array.isArray(product.images) ? product.images[0] : undefined,
  });
}

export default function ProductLayout({ children }) {
  return children;
}
