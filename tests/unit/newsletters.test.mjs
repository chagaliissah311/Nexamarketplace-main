import { describe, expect, it } from "vitest";
import { normalizeSubscriberEmail } from "../../modules/newsletters/newsletters.service.js";

describe("newsletter email policy", () => {
  it("normalizes valid email addresses", () => expect(normalizeSubscriberEmail(" User@Example.COM ")).toBe("user@example.com"));
  it("rejects invalid email addresses", () => expect(() => normalizeSubscriberEmail("not-an-email")).toThrow("INVALID_EMAIL"));
});
