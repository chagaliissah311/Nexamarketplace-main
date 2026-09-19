import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ send: vi.fn(), sign: vi.fn() }));
vi.mock("@/lib/r2.js", () => ({ r2: { send: mocks.send } }));
vi.mock("@aws-sdk/s3-request-presigner", () => ({ getSignedUrl: mocks.sign }));
import { privateTicketPdfKey, ticketPdfExists, storeTicketPdf, signTicketDownload } from "@/lib/ticketStorage.js";
import { ticketPdfRequest } from "@/lib/ticketPdfRequest.js";

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("R2_TICKET_BUCKET_NAME", "private-tickets");
  vi.stubEnv("R2_BUCKET_NAME", "public-assets");
});

it("only treats missing objects as cache misses", async () => {
  mocks.send.mockRejectedValueOnce(Object.assign(new Error(), { name: "NotFound" }));
  expect(await ticketPdfExists("key")).toBe(false);
  mocks.send.mockRejectedValueOnce(Object.assign(new Error("Denied"), { name: "AccessDenied" }));
  await expect(ticketPdfExists("key")).rejects.toThrow("Denied");
  mocks.send.mockRejectedValueOnce(new Error("Timeout"));
  await expect(ticketPdfExists("key")).rejects.toThrow("Timeout");
});

it.each([undefined, "", "  ", "nexa-pdfs"])("uses the existing private bucket with override %s", async (override) => {
  vi.stubEnv("R2_TICKET_BUCKET_NAME", override);
  vi.stubEnv("R2_BUCKET_NAME", "nexa-pdfs");
  await expect(ticketPdfExists("key")).resolves.toBe(true);
  await storeTicketPdf("key", Buffer.from("pdf"));
  await signTicketDownload("key", "code");
  for (const [command] of mocks.send.mock.calls) expect(command.input.Bucket).toBe("nexa-pdfs");
  expect(mocks.sign.mock.calls[0][1].input.Bucket).toBe("nexa-pdfs");
});

it("fails before storage access when no bucket is configured", async () => {
  vi.stubEnv("R2_TICKET_BUCKET_NAME", "");
  vi.stubEnv("R2_BUCKET_NAME", "");
  await expect(ticketPdfExists("key")).rejects.toThrow("Configure R2");
  await expect(storeTicketPdf("key", Buffer.from("pdf"))).rejects.toThrow("Configure R2");
  await expect(signTicketDownload("key", "code")).rejects.toThrow("Configure R2");
  expect(mocks.send).not.toHaveBeenCalled();
  expect(mocks.sign).not.toHaveBeenCalled();
});

it("signs a 60-second attachment URL for the private bucket", async () => {
  mocks.sign.mockResolvedValue("signed-url");
  expect(await signTicketDownload("key", "CODE")).toBe("signed-url");
  const [, command, options] = mocks.sign.mock.calls[0];
  expect(command.input).toEqual({ Bucket: "private-tickets", Key: "key", ResponseContentDisposition: 'attachment; filename="NexaAfriqa-CODE.pdf"', ResponseCacheControl: "private, no-store" });
  expect(options.expiresIn).toBe(60);
});

it("changes the PDF key after a transfer but not a resend", () => {
  const ticket = { id: "t1", userId: "u1", attendeeName: "First" };
  expect(privateTicketPdfKey({ ...ticket, resentAt: new Date() })).toBe(privateTicketPdfKey(ticket));
  expect(privateTicketPdfKey({ ...ticket, userId: "u2", attendeeName: "Second" })).not.toBe(privateTicketPdfKey(ticket));
});

it("deduplicates request bursts while permitting a later retry", () => {
  expect(ticketPdfRequest("t1", 60001).id).toBe(ticketPdfRequest("t1", 65000).id);
  expect(ticketPdfRequest("t1", 60001).id).not.toBe(ticketPdfRequest("t1", 120001).id);
});

it("regenerates PDFs when the tier name, tier ID or seat changes", () => {
  const ticket = { id: "t1", tierId: "standard", tier: { name: "Standard Admission" }, seatLabel: "General Admission" };
  for (const change of [{ tierId: "vip" }, { tier: { name: "VIP" } }, { seatLabel: null }]) {
    expect(privateTicketPdfKey({ ...ticket, ...change })).not.toBe(privateTicketPdfKey(ticket));
  }
});
