import { describe, expect, it } from "vitest";
import robots from "@/app/robots.js";
import sitemap from "@/app/sitemap.js";
import { siteBaseUrl } from "@/lib/shareMetadata";

describe("search discovery metadata", () => {
  it("allows public crawling and points crawlers to the absolute sitemap URL", () => {
    expect(robots()).toEqual({
      rules: { userAgent: "*", allow: "/", disallow: "/api/" },
      sitemap: new URL("/sitemap.xml", siteBaseUrl).toString(),
    });
  });

  it("lists public sections with absolute canonical URLs, excluding private pages", () => {
    const entries = sitemap();
    const urls = entries.map(({ url }) => url);

    expect(urls).toContain(new URL("/", siteBaseUrl).toString());
    expect(urls).toContain(new URL("/events", siteBaseUrl).toString());
    expect(urls).toContain(new URL("/fundraising", siteBaseUrl).toString());
    expect(urls.every((url) => url.startsWith("https://"))).toBe(true);
    expect(urls).not.toContain(new URL("/favorites", siteBaseUrl).toString());
    expect(urls).not.toContain(new URL("/fundraising/dashboard", siteBaseUrl).toString());
  });
});