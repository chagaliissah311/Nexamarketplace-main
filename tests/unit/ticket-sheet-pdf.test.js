import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { buildTicketSheetPdf } from "@/lib/ticketPdf";
import { createTicketQrCode } from "@/lib/ticketQr";

describe("ticket sheet PDF", () => {
  it("creates A4 pages with at most ten real tickets per page", async () => {
    const qrCode = await createTicketQrCode("opaque-test-token");
    const ticket = (index) => ({ ticketCode: `CODE-${index}`, qrCode, tier: { name: "Student" }, event: { title: "Campus Event", startsAt: new Date("2027-04-05T12:00:00Z") } });
    const bytes = await buildTicketSheetPdf(Array.from({ length: 11 }, (_, index) => ticket(index)));
    const document = await PDFDocument.load(bytes);
    expect(document.getPageCount()).toBe(2);
    expect(document.getPage(0).getSize().width).toBeCloseTo(595.28, 0);
    expect(document.getPage(0).getSize().height).toBeCloseTo(841.89, 0);
    expect(document.getPage(1).getSize().height).toBeCloseTo(841.89, 0);
  });

  it("handles a partial final page without creating filler tickets", async () => {
    const qrCode = await createTicketQrCode("opaque-test-token");
    const bytes = await buildTicketSheetPdf([{ ticketCode: "ONE", qrCode, tier: { name: "VIP" }, event: { title: "Event" } }]);
    const document = await PDFDocument.load(bytes);
    expect(document.getPageCount()).toBe(1);
    expect(document.getPage(0).node.Contents()).toBeDefined();
  });
});
