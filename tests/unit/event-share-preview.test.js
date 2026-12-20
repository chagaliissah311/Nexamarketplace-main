import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findPublishedEventBySlug: vi.fn(),
  captureImage: vi.fn(),
}));

vi.mock("@/modules/entertainment/entertainment.repository.js", () => ({
  findPublishedEventBySlug: mocks.findPublishedEventBySlug,
}));
vi.mock("next/og", () => ({
  ImageResponse: class extends Response {
    constructor(element, options) {
      mocks.captureImage(element, options);
      super("preview-image", { status: 200, headers: { "Content-Type": "image/png", ...options.headers } });
    }
  },
}));

import { generateMetadata } from "@/app/(public)/events/[slug]/layout.jsx";
import { GET } from "@/app/api/events/share-image/route.js";

const event = {
  title: "Campus Got Talent",
  description: "A campus talent competition.",
  venue: "Forestry Grounds, UoE",
  startsAt: new Date("2027-01-30T14:00:00.000Z"),
  heroImage: "https://ik.imagekit.io/nexamarketplace/events/talent-poster.jpg",
  product: { images: [] },
};

describe("event share preview", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findPublishedEventBySlug.mockResolvedValue(event);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("image-bytes", {
      status: 200,
      headers: { "Content-Type": "image/jpeg", "Content-Length": "12" },
    })));
  });

  it("points WhatsApp/Open Graph and Twitter metadata at the generated event card", async () => {
    const metadata = await generateMetadata({ params: Promise.resolve({ slug: "campus-got-talent" }) });

    expect(metadata.openGraph.images[0]).toEqual(expect.objectContaining({
      url: "https://nexaafriqa.com/api/events/share-image?slug=campus-got-talent",
      width: 1200,
      height: 630,
    }));
    expect(metadata.twitter.images).toEqual([metadata.openGraph.images[0].url]);
    expect(metadata.other["twitter:image:alt"]).toBe(metadata.openGraph.images[0].alt);
    expect(metadata.openGraph.title).toContain("Campus Got Talent");
    expect(metadata.openGraph.description).toContain("campus talent competition");
  });

  it("renders an event card using the trusted ImageKit poster", async () => {
    const response = await GET(new Request("https://nexaafriqa.com/api/events/share-image?slug=campus-got-talent"));

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    const [imageUrl, imageOptions] = globalThis.fetch.mock.calls[0];
    expect(String(imageUrl)).toBe(event.heroImage);
    expect(imageOptions.headers).toEqual({ Accept: "image/jpeg,image/png,image/webp" });
    expect(mocks.captureImage).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ width: 1200, height: 630 }));
  });

  it("does not fetch an untrusted external poster URL", async () => {
    mocks.findPublishedEventBySlug.mockResolvedValue({ ...event, heroImage: "https://attacker.example/poster.jpg" });

    const response = await GET(new Request("https://nexaafriqa.com/api/events/share-image?slug=campus-got-talent"));

    expect(response.status).toBe(200);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});
