import { describe, expect, it, vi } from "vitest";

const repository = vi.hoisted(() => ({
  listPublicReviews: vi.fn(),
  listPublicLegacyRatings: vi.fn(),
  aggregateMarketplaceReviews: vi.fn(),
  aggregateMarketplaceLegacyRatings: vi.fn(),
}));

vi.mock("@/modules/reviews/reviews.repository.js", () => repository);

import { getMarketplaceReviews } from "@/modules/reviews/reviews.service.js";

describe("marketplace reviews", () => {
  it("combines current reviews with legacy ratings and calculates weighted stats", async () => {
    repository.listPublicReviews.mockResolvedValue([{ id: "review-1", rating: 5, body: "Excellent", verified: true, createdAt: "2026-08-29T12:00:00Z" }]);
    repository.listPublicLegacyRatings.mockResolvedValue([{ id: "rating-1", rating: 3, review: "Useful", createdAt: "2026-08-28T12:00:00Z" }]);
    repository.aggregateMarketplaceReviews.mockResolvedValue({ _avg: { rating: 5 }, _count: { rating: 1 } });
    repository.aggregateMarketplaceLegacyRatings.mockResolvedValue({ _avg: { rating: 3 }, _count: { rating: 1 } });

    const result = await getMarketplaceReviews();

    expect(result.stats).toEqual({ average: 4, count: 2 });
    expect(result.reviews).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "review-1", body: "Excellent" }),
      expect.objectContaining({ id: "legacy-rating-1", body: "Useful", verified: true }),
    ]));
  });
});
