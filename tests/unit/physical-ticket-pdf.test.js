import { afterEach, describe, expect, it, vi } from "vitest";
import { PDFDocument } from "pdf-lib";
import {
  buildPayFirstTicketPdf,
  payFirstPdfFilename,
  physicalTicketQrPayload,
  validatePhysicalTicketQrBaseUrl,
  splitPhysicalTicketPdfChunks,
} from "@/lib/physicalTicketPdf";

afterEach(() => vi.unstubAllGlobals());

describe("pay-first browser PDF helpers", () => {
  it("creates the public ticket QR payload from the configured site URL", () => {
    expect(physicalTicketQrPayload("CGT-ABCD-EFGH", "https://nexaafriqa.com/"))
      .toBe("https://nexaafriqa.com/t/CGT-ABCD-EFGH");
  });

  it.each(["", "http://example.com", "https://localhost", "https://127.0.0.1", "https://nexa.vercel.app", "https://preview.example.com"])("rejects unsafe or empty QR bases: %s", (base) => {
    expect(() => validatePhysicalTicketQrBaseUrl(base)).toThrow();
  });

  it("requires a configured valid QR base before PDF generation", async () => {
    await expect(buildPayFirstTicketPdf({ tickets: [{ shortCode: "CGT-ABCD-EFGH" }], siteUrl: "" }))
      .rejects.toThrow("NEXT_PUBLIC_BASE_URL");
  });

  it("splits saved codes into files of at most 500 tickets", () => {
    const tickets = Array.from({ length: 501 }, (_, index) => ({
      id: `ticket-${index}`,
      shortCode: `CGT-${String(index).padStart(4, "0")}-EFGH`,
    }));
    const chunks = splitPhysicalTicketPdfChunks(tickets);
    expect(chunks).toHaveLength(2);
    expect(chunks[0]).toHaveLength(500);
    expect(chunks[1]).toHaveLength(1);
  });

  it("uses the required event and tier batch filename", () => {
    expect(payFirstPdfFilename("Campus Got Talent", "Student", 3, null))
      .toBe("CAMPUS-GOT-TALENT-STUDENT-batch3.pdf");
    expect(payFirstPdfFilename("Campus Got Talent", "Student", 3, 2))
      .toBe("CAMPUS-GOT-TALENT-STUDENT-batch3-part2.pdf");
    expect(payFirstPdfFilename("Eagles Drama Showcase", "Regular", 4))
      .toBe("EAGLES-DRAMA-SHOWCASE-REGULAR-batch4.pdf");
  });

  it("generates A4 pages containing the saved venue and public QR payload", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: false,
    }));
    const eventTitle = "Eagles Drama Showcase";
    const venue = "Forestry Grounds, University of Eldoret Main Campus";
    const bytes = await buildPayFirstTicketPdf({
      tickets: [
        { id: "ticket-1", shortCode: "CGT-ABCD-EFGH" },
        { id: "ticket-2", shortCode: "CGT-JKLM-NPQR" },
      ],
      event: {
        title: eventTitle,
        venue,
        startsAt: "2026-12-03T16:00:00.000Z",
      },
      tierName: "Student",
      tierPriceKes: 200,
      siteUrl: "https://nexaafriqa.com",
    });
    const pdf = await PDFDocument.load(bytes);

    expect(pdf.getPageCount()).toBe(1);
    expect(pdf.getPage(0).getSize()).toMatchObject({ width: 595.28, height: 841.89 });
    expect(pdf.getTitle()).toBe(eventTitle);
    expect(pdf.getSubject()).toContain(eventTitle);
    expect(pdf.getSubject()).toContain(venue);
    expect(physicalTicketQrPayload("CGT-ABCD-EFGH", "https://nexaafriqa.com"))
      .toBe("https://nexaafriqa.com/t/CGT-ABCD-EFGH");
  });
});
