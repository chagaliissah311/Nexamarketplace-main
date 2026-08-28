import { describe, expect, it } from "vitest";
import { createCatalogueItem, makeEducationSlug } from "../../modules/education/education-admin.service.js";

describe("education administration policy", () => {
  it("creates stable catalogue slugs", () => {
    expect(makeEducationSlug("  Bachelor of Arts & Design  ")).toBe("bachelor-of-arts-design");
  });

  it("requires parent ownership for nested catalogue records", () => {
    expect(() => createCatalogueItem({ type: "course", name: "Media Studies" })).toThrow("A parent record is required");
  });
});
