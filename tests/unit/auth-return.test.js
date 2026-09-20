import { describe, expect, it } from "vitest";
import { safeReturnPath, signInHref } from "../../lib/authReturn";

describe("authentication return paths", () => {
  it.each([
    "/events/concert/checkout?utm_campaign=summer",
    "/events/concert?ref=invite#audition-application",
  ])("preserves the complete destination %s", (destination) => {
    const login = new URL(signInHref(destination), "https://example.com");
    expect(login.pathname).toBe("/sign-in");
    expect(login.searchParams.get("redirect_url")).toBe(destination);
    expect(safeReturnPath(destination)).toBe(destination);
  });

  it.each([undefined, ["/events"], "https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "/\n/evil.example"])("rejects unsafe return destinations: %s", (destination) => {
    expect(safeReturnPath(destination)).toBe("/");
  });
});
