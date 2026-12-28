import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveEventBranding, fetchEventBrandLogo } from "@/lib/eventBranding";
import { buildTicketEmailHtml, buildGroupBundleTicketEmailHtml } from "@/lib/ticketEmail";
import { buildTicketPdf } from "@/lib/ticketPdf";
import { createTicketQrCode } from "@/lib/ticketQr";
import { PDFDocument } from "pdf-lib";

afterEach(() => vi.unstubAllGlobals());

describe("event ticket branding", () => {
  it("uses linked store identity and logo ahead of event supplied organizer text", () => {
    expect(resolveEventBranding({ organizerName: "Unrelated", store: { name: "Qrown Fest Events", logo: "https://ik.imagekit.io/account/logo.png" } }))
      .toEqual({ name: "Qrown Fest Events", logo: "https://ik.imagekit.io/account/logo.png", poweredBy: "NexaAfriqa" });
  });

  it("falls back to organizerName, then platform branding for legacy events", () => {
    expect(resolveEventBranding({ organizerName: "Campus Events" }).name).toBe("Campus Events");
    expect(resolveEventBranding({ store: { name: "  ", logo: "/placeholder.png" } }))
      .toEqual({ name: "NexaAfriqa Events", logo: "/placeholder.png", poweredBy: "NexaAfriqa" });
    expect(resolveEventBranding(null).name).toBe("NexaAfriqa Events");
  });

  it("brands standard and group emails while escaping names and keeping attribution", () => {
    const event = { title: "Campus Got Talent", store: { name: "Qrown <Fest>", logo: "https://ik.imagekit.io/acct/logo.png" } };
    const html = buildTicketEmailHtml({ event, eventTitle: event.title, ticketCode: "CODE", ticketTier: "VIP" });
    expect(html).toContain("Qrown &lt;Fest&gt;");
    expect(html).toContain("Campus Got Talent");
    expect(html).toContain("https://ik.imagekit.io/acct/logo.png");
    expect(html).toContain("Powered by NexaAfriqa");
    const group = buildGroupBundleTicketEmailHtml({ event, eventTitle: event.title, bundleGroups: [] });
    expect(group).toContain("Qrown &lt;Fest&gt;");
    expect(group).toContain("Powered by NexaAfriqa");
  });

  it("skips untrusted and failed logo sources without failing ticket generation", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error("unsupported source"));
    vi.stubGlobal("fetch", fetchMock);
    expect(await fetchEventBrandLogo("http://127.0.0.1/private")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await fetchEventBrandLogo("https://ik.imagekit.io/account/logo.svg")).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("continues generating branded ticket PDFs when the linked logo is unsupported", async () => {
    const qrCode = await createTicketQrCode("branding-test-ticket");
    const bytes = await buildTicketPdf({
      ticketCode: "BRAND-001",
      event: { title: "Campus Got Talent", organizerName: "Wrong Organizer", store: { name: "Qrown Fest Events", logo: "https://example.org/logo.png" } },
      tier: { name: "VIP" },
    }, qrCode);
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
  });
});
