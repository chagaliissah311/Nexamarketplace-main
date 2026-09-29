import { describe, expect, it } from "vitest";
import { publicProductWhere } from "@/lib/publicProductVisibility";

describe("public product visibility", () => {
  it("excludes rentals and all event-backed products, including events without an organizer name", () => {
    expect(publicProductWhere).toEqual({
      NOT: [
        { category: "KENYAN_RENTAL_HOUSES" },
        { event: { isNot: null } },
        { archivedAt: { not: null } },
      ],
    });
  });
});
