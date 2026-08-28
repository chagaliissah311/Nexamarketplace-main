import { describe, expect, it } from "vitest";
import { classifyListing, LISTING_KIND, validateListingKind } from "../../modules/catalog/domain/listing-kind.js";

describe("catalog listing boundaries", () => {
  it("keeps rentals out of the marketplace kind", () => {
    expect(classifyListing({ category: "KENYAN_RENTAL_HOUSES", type: "IN_PERSON_SESSION" })).toBe(LISTING_KIND.RENTAL);
  });

  it("distinguishes custom services from ordinary events", () => {
    expect(classifyListing({ category: "MUSIC", type: "IN_PERSON_SESSION", isCustomService: true })).toBe(LISTING_KIND.CUSTOM_SERVICE);
    expect(classifyListing({ category: "MUSIC", type: "IN_PERSON_SESSION", isCustomService: false })).toBe(LISTING_KIND.EVENT);
  });

  it("prevents listings crossing store boundaries", () => {
    expect(() => validateListingKind({ category: "KENYAN_RENTAL_HOUSES" }, { storeType: "GENERAL" })).toThrow(/cannot publish rental/i);
    expect(() => validateListingKind({ category: "MUSIC", type: "DIGITAL_DOWNLOAD" }, { storeType: "RENTALS" })).toThrow(/only publish rental/i);
  });
});
