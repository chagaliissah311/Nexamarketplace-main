import { describe, expect, it } from "vitest";
import { extractTicketCode } from "@/lib/ticketScan";

describe("extractTicketCode", () => {
  it("accepts raw ticket codes", () => {
    expect(extractTicketCode("1452332B-AE9")).toBe("1452332B-AE9");
  });

  it("extracts codes from digital ticket QR URLs", () => {
    expect(extractTicketCode("https://nexaafriqa.com/check-in/1452332B-AE9"))
      .toBe("1452332B-AE9");
  });

  it("extracts short codes from physical ticket QR URLs", () => {
    expect(extractTicketCode("https://nexaafriqa.com/t/CGT-ABCD-EFGH"))
      .toBe("CGT-ABCD-EFGH");
  });

  it("rejects URLs outside supported ticket paths", () => {
    expect(extractTicketCode("https://nexaafriqa.com/events/campus"))
      .toBe("");
  });
});