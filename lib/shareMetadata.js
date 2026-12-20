const configuredSiteUrl = new URL(process.env.NEXT_PUBLIC_BASE_URL || "https://nexaafriqa.com");
configuredSiteUrl.protocol = "https:";
configuredSiteUrl.pathname = configuredSiteUrl.pathname.replace(/\/+$/, "");
configuredSiteUrl.search = "";
configuredSiteUrl.hash = "";

export const siteBaseUrl = configuredSiteUrl;
export const defaultShareImageUrl = new URL("/opengraph-image", siteBaseUrl).toString();

function cleanText(value, fallback, maxLength) {
  const text = typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  if (!text) return fallback;
  if (text.length <= maxLength) return text;
  const truncated = text.slice(0, maxLength - 1);
  const lastSpace = truncated.lastIndexOf(" ");
  return `${truncated.slice(0, lastSpace > 0 ? lastSpace : maxLength - 1).trimEnd()}…`;
}

function absoluteHttpsUrl(value, fallback) {
  const url = new URL(typeof value === "string" && value.trim() ? value : fallback, siteBaseUrl);
  url.protocol = "https:";
  return url.toString();
}

export function createShareMetadata({ title, description, path, image, type = "website", noindex = false }) {
  const shareTitle = cleanText(title, "NexaAfriqa | Shop, Book, Learn and Connect", 70);
  const shareDescription = cleanText(
    description,
    "Discover trusted products, services, events, rentals, creators, and learning resources across Kenya.",
    155,
  );
  const imageUrl = absoluteHttpsUrl(image, defaultShareImageUrl);
  const canonicalUrl = path ? absoluteHttpsUrl(path, "/") : null;
  const imageData = {
    url: imageUrl,
    width: 1200,
    height: 630,
    alt: shareTitle,
  };

  return {
    title: shareTitle,
    description: shareDescription,
    ...(noindex ? { robots: { index: false, follow: false } } : {}),
    ...(canonicalUrl ? { alternates: { canonical: canonicalUrl } } : {}),
    openGraph: {
      type,
      title: shareTitle,
      description: shareDescription,
      siteName: "NexaAfriqa",
      locale: "en_KE",
      ...(canonicalUrl ? { url: canonicalUrl } : {}),
      images: [imageData],
    },
    twitter: {
      card: "summary_large_image",
      title: shareTitle,
      description: shareDescription,
      images: [imageUrl],
    },
    other: {
      "twitter:image:alt": shareTitle,
    },
  };
}
