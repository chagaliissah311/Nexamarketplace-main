import { describe, expect, it } from "vitest";
import { publicProductWhere } from "@/lib/publicProductVisibility";

describe("public product visibility", () => {
  it("excludes rentals and products backing organizer-created events", () => {
    expect(publicProductWhere).toEqual({
      NOT: [
        { category: "KENYAN_RENTAL_HOUSES" },
        { event: { is: { organizerName: { not: null } } } },
        { archivedAt: { not: null } },
      ],
    });
  });
});
