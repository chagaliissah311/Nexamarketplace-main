import { describe, expect, it } from "vitest";
import { formatEventDateTimeLocal, parseEventDateTimeLocal } from "@/lib/eventDateTime";

describe("event date-time conversion", () => {
  it("round-trips Nairobi local time without shifting the displayed date or time", () => {
    const date = parseEventDateTimeLocal("2027-01-30T09:30");

    expect(date.toISOString()).toBe("2027-01-30T06:30:00.000Z");
    expect(formatEventDateTimeLocal(date)).toBe("2027-01-30T09:30");
  });

  it("handles a local time that falls on the previous UTC date", () => {
    const date = parseEventDateTimeLocal("2027-01-30T00:30");

    expect(date.toISOString()).toBe("2027-01-29T21:30:00.000Z");
    expect(formatEventDateTimeLocal(date)).toBe("2027-01-30T00:30");
  });

  it("rejects impossible local dates", () => {
    expect(Number.isNaN(parseEventDateTimeLocal("2027-02-30T09:30").getTime())).toBe(true);
  });
});
