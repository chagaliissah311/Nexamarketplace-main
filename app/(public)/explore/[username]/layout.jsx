import { getPublicStoreByUsername } from "@/modules/stores";
import { createShareMetadata } from "@/lib/shareMetadata";

export async function generateMetadata({ params }) {
  const { username } = await params;
  const store = await getPublicStoreByUsername(username);
  const path = `/explore/${encodeURIComponent(username)}`;

  if (!store) {
    return createShareMetadata({
      title: "Store not found | NexaAfriqa",
      description: "This seller profile is unavailable.",
      path,
    });
  }

  return createShareMetadata({
    title: `${store.name} | NexaAfriqa`,
    description: store.description || `Browse products and services from ${store.name} on NexaAfriqa.`,
    path,
    image: store.bannerImage || store.logo,
  });
}

export default function StoreProfileLayout({ children }) {
  return children;
}
