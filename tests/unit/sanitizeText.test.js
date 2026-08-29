import { describe, expect, it } from "vitest";
import { decodeStoredText, sanitizeText } from "@/lib/sanitize.js";

describe("plain-text sanitization", () => {
  it("preserves punctuation without storing HTML entities", () => {
    expect(sanitizeText("Hi, I'm interested & ready.")).toBe("Hi, I'm interested & ready.");
  });

  it("removes angle brackets from text input", () => {
    expect(sanitizeText("<script>alert('x')</script>")).toBe("scriptalert('x')/script");
  });

  it("decodes legacy single and double encoded entities", () => {
    expect(decodeStoredText("I&#39;m &amp; I&amp;#39;m")).toBe("I'm & I'm");
  });
});
