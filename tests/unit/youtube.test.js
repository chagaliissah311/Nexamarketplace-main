import { describe, expect, it } from "vitest";
import { getYouTubeEmbedUrl, getYouTubeThumbnailUrl, getYouTubeVideoId } from "@/lib/youtube";

describe("YouTube promotional URLs", () => {
  it.each([
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://youtu.be/dQw4w9WgXcQ?t=10",
    "https://youtube.com/shorts/dQw4w9WgXcQ",
    "https://youtube.com/live/dQw4w9WgXcQ",
    "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
  ])("extracts the video ID from %s", (url) => {
    expect(getYouTubeVideoId(url)).toBe("dQw4w9WgXcQ");
  });

  it("rejects non-YouTube and malformed URLs", () => {
    expect(getYouTubeVideoId("https://example.com/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(getYouTubeVideoId("not a URL")).toBeNull();
  });

  it("builds privacy-enhanced embeds and thumbnails", () => {
    const url = "https://youtu.be/dQw4w9WgXcQ";
    expect(getYouTubeEmbedUrl(url)).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(getYouTubeThumbnailUrl(url)).toBe("https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg");
  });
});
