import { siteBaseUrl } from "@/lib/shareMetadata";

export default function robots() {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: "/api/",
    },
    sitemap: new URL("/sitemap.xml", siteBaseUrl).toString(),
  };
}