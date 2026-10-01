import { describe, expect, it } from "vitest";
import { buildFundraisingCsv, buildFundraisingPdf } from "@/modules/fundraising";

describe("fundraising report exports", () => {
  it("quotes CSV fields and neutralizes spreadsheet formulas", () => {
    const csv = buildFundraisingCsv({ columns: ["Campaign", "Value"], rows: [["A, B", "=HYPERLINK(\"x\")"]] });
    expect(csv).toContain('"A, B"');
    expect(csv).toContain('"\'=HYPERLINK(""x"")"');
  });

  it("generates a valid non-empty PDF", () => {
    const pdf = buildFundraisingPdf({ title: "Fundraising donations", columns: ["ID", "KES"], rows: [["donation-1", "50.00"]], generatedAt: new Date("2026-10-01T00:00:00.000Z") });
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.byteLength).toBeGreaterThan(500);
  });
});