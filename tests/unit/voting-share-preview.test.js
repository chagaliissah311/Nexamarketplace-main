import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getNomineeForShare: vi.fn() }));

vi.mock("@/modules/voting", () => ({ getNomineeForShare: mocks.getNomineeForShare }));

import { generateMetadata } from "@/app/(public)/votes/nominees/[id]/layout.jsx";

describe("nominee share metadata", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders nominee-specific absolute Open Graph and Twitter metadata", async () => {
    mocks.getNomineeForShare.mockResolvedValue({
      name: "Amina Otieno",
      category: "MUSIC",
      bio: "An award-winning vocalist.",
      imageUrl: "https://images.example.com/amina.jpg",
    });

    const metadata = await generateMetadata({ params: Promise.resolve({ id: "amina-otieno" }) });

    expect(metadata.alternates.canonical).toBe("https://nexaafriqa.com/votes/nominees/amina-otieno");
    expect(metadata.openGraph).toMatchObject({
      type: "article",
      title: "Amina Otieno | NexaAfriqa Votes",
      description: "An award-winning vocalist.",
      url: metadata.alternates.canonical,
    });
    expect(metadata.openGraph.images[0].url).toBe("https://images.example.com/amina.jpg");
    expect(metadata.twitter).toMatchObject({
      card: "summary_large_image",
      title: metadata.openGraph.title,
      description: metadata.openGraph.description,
      images: [metadata.openGraph.images[0].url],
    });
  });

  it("marks unavailable nominees noindex", async () => {
    mocks.getNomineeForShare.mockResolvedValue(null);

    const metadata = await generateMetadata({ params: Promise.resolve({ id: "missing" }) });

    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(metadata.alternates.canonical).toBe("https://nexaafriqa.com/votes/nominees/missing");
  });
});