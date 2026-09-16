// @vitest-environment node
import { describe, expect, it } from "vitest";
import { localDateTimeToIso, toLocalDateTimeInput } from "../../lib/localDateTime.js";

describe("organizer date inputs", () => {
  it("preserves the selected local time through saving and reloading", () => {
    const input = "2026-09-16T17:18";
    const saved = localDateTimeToIso(input);
    expect(saved).toBe(new Date(2026, 8, 16, 17, 18).toISOString());
    expect(saved).toMatch(/Z$/);
    expect(toLocalDateTimeInput(saved)).toBe(input);
  });

  it("displays an offset timestamp in the browser's local time", () => {
    const date = new Date("2026-09-16T23:18:00-07:00");
    const input = toLocalDateTimeInput(date.toISOString());
    expect(new Date(input).getTime()).toBe(date.getTime());
  });

  it("keeps optional application deadlines unset", () => {
    expect(localDateTimeToIso("")).toBeNull();
    expect(toLocalDateTimeInput(null)).toBe("");
  });
});
