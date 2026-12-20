import { describe, expect, it } from "vitest";
import { createShareMetadata, defaultShareImageUrl, siteBaseUrl } from "../../lib/shareMetadata.js";

describe("createShareMetadata", () => {
  it("creates absolute canonical, Open Graph, and Twitter URLs", () => {
    const metadata = createShareMetadata({
      title: "Test listing",
      description: "A listing description.",
      path: "/product/item-1",
      image: "/images/item.jpg",
    });

    const canonicalUrl = new URL("/product/item-1", siteBaseUrl).toString();
    const imageUrl = new URL("/images/item.jpg", siteBaseUrl).toString();

    expect(metadata.alternates.canonical).toBe(canonicalUrl);
    expect(metadata.openGraph.url).toBe(canonicalUrl);
    expect(metadata.openGraph.title).toBe("Test listing");
    expect(metadata.openGraph.description).toBe("A listing description.");
    expect(metadata.openGraph.images[0].url).toBe(imageUrl);
    expect(metadata.openGraph.siteName).toBe("NexaAfriqa");
    expect(metadata.twitter.card).toBe("summary_large_image");
    expect(metadata.twitter.images).toEqual([imageUrl]);
  });

  it("uses the generated branded card and shortens oversized copy", () => {
    const metadata = createShareMetadata({
      title: "A very long title ".repeat(8),
      description: "A very long description ".repeat(12),
      path: "/events/demo",
    });

    expect(metadata.openGraph.images[0].url).toBe(defaultShareImageUrl);
    expect(metadata.twitter.images).toEqual([defaultShareImageUrl]);
    expect(metadata.title.length).toBeLessThanOrEqual(70);
    expect(metadata.description.length).toBeLessThanOrEqual(155);
    expect(metadata.alternates.canonical.startsWith("https://")).toBe(true);
    expect(metadata.openGraph.images[0].url.startsWith("https://")).toBe(true);
  });

  it("marks private pages noindex while keeping their preview URLs absolute", () => {
    const metadata = createShareMetadata({
      title: "Private page",
      description: "A private account page.",
      path: "/account/private",
      noindex: true,
    });

    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(metadata.alternates.canonical).toBe("https://nexaafriqa.com/account/private");
    expect(metadata.openGraph.url).toBe(metadata.alternates.canonical);
    expect(metadata.openGraph.images[0].url).toBe(defaultShareImageUrl);
    expect(metadata.twitter.images).toEqual([defaultShareImageUrl]);
  });
});
