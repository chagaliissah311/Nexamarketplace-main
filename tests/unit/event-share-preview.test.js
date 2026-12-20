import { beforeEach, describe, expect, it, vi } from "vitest";
import { defaultShareImageUrl } from "@/lib/shareMetadata";

const mocks = vi.hoisted(() => ({ findPublishedEventBySlug: vi.fn() }));

vi.mock("@/modules/entertainment/entertainment.repository.js", () => ({
  findPublishedEventBySlug: mocks.findPublishedEventBySlug,
}));
import { generateMetadata } from "@/app/(public)/events/[slug]/layout.jsx";

const event = {
  title: "Campus Got Talent",
  description: "A campus talent competition.",
  venue: "Forestry Grounds, UoE",
  startsAt: new Date("2027-01-30T14:00:00.000Z"),
  heroImage: "https://ik.imagekit.io/nexamarketplace/events/talent-poster.jpg",
  product: { images: [] },
};

describe("event share preview", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    mocks.findPublishedEventBySlug.mockResolvedValue(event);
  });

  it("uses the event poster directly for Open Graph and Twitter previews", async () => {
    const metadata = await generateMetadata({ params: Promise.resolve({ slug: "campus-got-talent" }) });

    expect(metadata.openGraph.images[0]).toEqual(expect.objectContaining({
      url: `${event.heroImage}?tr=w-1200%2Ch-630%2Cc-at_least%2Cfo-auto`,
      width: 1200,
      height: 630,
    }));
    expect(metadata.twitter.images).toEqual([metadata.openGraph.images[0].url]);
    expect(metadata.other["twitter:image:alt"]).toBe(metadata.openGraph.images[0].alt);
    expect(metadata.openGraph.title).toContain("Campus Got Talent");
    expect(metadata.openGraph.description).toContain("campus talent competition");
  });

  it("uses the working branded image when an event has no poster", async () => {
    mocks.findPublishedEventBySlug.mockResolvedValue({ ...event, heroImage: null, product: { images: [] } });

    const metadata = await generateMetadata({ params: Promise.resolve({ slug: "campus-got-talent" }) });

    expect(metadata.openGraph.images[0].url).toBe(defaultShareImageUrl);
    expect(metadata.twitter.images).toEqual([defaultShareImageUrl]);
  });

  it("does not publish untrusted poster URLs in social metadata", async () => {
    mocks.findPublishedEventBySlug.mockResolvedValue({ ...event, heroImage: "https://attacker.example/poster.jpg" });

    const metadata = await generateMetadata({ params: Promise.resolve({ slug: "campus-got-talent" }) });

    expect(metadata.openGraph.images[0].url).toBe(defaultShareImageUrl);
    expect(metadata.twitter.images).toEqual([defaultShareImageUrl]);
  });
});
