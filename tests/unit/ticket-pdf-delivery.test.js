import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(), owned: vi.fn(), exists: vi.fn(), sign: vi.fn(), send: vi.fn(),
  find: vi.fn(), build: vi.fn(), store: vi.fn(), rate: vi.fn(),
}));
vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth }));
vi.mock("@/modules/ticketing", () => ({ getOwnedTicket: mocks.owned, resendOwnedTicket: vi.fn(), transferOwnedTicket: vi.fn() }));
vi.mock("@/lib/redisRateLimiter", () => ({ checkRateLimit: mocks.rate }));
vi.mock("@/lib/logger", () => ({ default: { child: () => ({ error: vi.fn() }) } }));
vi.mock("@/lib/prisma", () => ({ default: { ticket: { findUnique: mocks.find } } }));
vi.mock("@/lib/ticketPdf.js", () => ({ buildTicketPdf: mocks.build }));
vi.mock("@/lib/ticketQr.js", () => ({ createTicketQrCode: vi.fn().mockResolvedValue("qr") }));
vi.mock("@/lib/ticketStorage", () => ({ privateTicketPdfKey: () => "private.pdf", ticketPdfExists: mocks.exists, signTicketDownload: mocks.sign, storeTicketPdf: mocks.store }));
vi.mock("@/inngest/client", () => ({ inngest: { send: mocks.send, createFunction: (config, handler) => ({ config, handler }) } }));

import { GET } from "@/app/api/tickets/[ticketCode]/route";
import { generateTicketPdf } from "@/inngest/ticketPdf";

const ticket = { id: "t1", ticketCode: "CODE", status: "ACTIVE", order: { isPaid: true, status: "PAID" } };
const request = () => new Request("https://example.com/api/tickets/CODE?format=pdf", { headers: { Accept: "application/json" } });
const context = { params: Promise.resolve({ ticketCode: "CODE" }) };
const run = () => generateTicketPdf.handler({ event: { data: { ticketId: "t1" } }, step: { run: (_name, fn) => fn() } });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.auth.mockResolvedValue({ userId: "owner" });
  mocks.owned.mockResolvedValue(ticket);
  mocks.find.mockResolvedValue(ticket);
  mocks.rate.mockResolvedValue({ allowed: true });
  mocks.exists.mockResolvedValue(false);
  mocks.send.mockResolvedValue({ ids: ["event"] });
  mocks.sign.mockResolvedValue("https://private.example/signed");
  mocks.build.mockResolvedValue(Buffer.from("%PDF-test"));
  mocks.store.mockResolvedValue(undefined);
});

describe("ticket download", () => {
  it("rejects unauthenticated and non-owner requests before accessing storage", async () => {
    mocks.auth.mockResolvedValueOnce({ userId: null });
    expect((await GET(request(), context)).status).toBe(401);
    mocks.owned.mockResolvedValueOnce(null);
    expect((await GET(request(), context)).status).toBe(404);
    expect(mocks.exists).not.toHaveBeenCalled();
    expect(mocks.sign).not.toHaveBeenCalled();
  });
  it("generates and stores missing files without depending on the queue", async () => {
    const response = await GET(request(), context);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ready", url: "https://private.example/signed" });
    expect(mocks.build).toHaveBeenCalledWith(ticket, "qr");
    expect(mocks.store).toHaveBeenCalledWith("private.pdf", Buffer.from("%PDF-test"));
    expect(mocks.send).not.toHaveBeenCalled();
  });
  it("returns a private signed URL or browser redirect for existing files", async () => {
    mocks.exists.mockResolvedValue(true);
    const response = await GET(request(), context);
    expect(await response.json()).toEqual({ status: "ready", url: "https://private.example/signed" });
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    const redirect = await GET(new Request(request().url), context);
    expect(redirect.status).toBe(302);
    expect(redirect.headers.get("Location")).toBe("https://private.example/signed");
    expect(mocks.send).not.toHaveBeenCalled();
  });
  it("does not enqueue or render during a storage outage", async () => {
    mocks.exists.mockRejectedValueOnce(new Error("Storage unavailable"));
    expect((await GET(request(), context)).status).toBe(503);
    expect(mocks.send).not.toHaveBeenCalled();
    expect(mocks.build).not.toHaveBeenCalled();
  });
  it("reports upload failure without returning a download URL", async () => {
    mocks.store.mockRejectedValueOnce(new Error("Upload failed"));
    expect((await GET(request(), context)).status).toBe(503);
    expect(mocks.sign).not.toHaveBeenCalled();
  });
  it("reports rendering failure without claiming preparation", async () => {
    mocks.build.mockRejectedValueOnce(new Error("Render failed"));
    expect((await GET(request(), context)).status).toBe(503);
    expect(mocks.store).not.toHaveBeenCalled();
    expect(mocks.sign).not.toHaveBeenCalled();
  });
  it("rejects oversized PDFs before uploading", async () => {
    mocks.build.mockResolvedValueOnce(Buffer.alloc(8 * 1024 * 1024 + 1));
    expect((await GET(request(), context)).status).toBe(503);
    expect(mocks.store).not.toHaveBeenCalled();
    expect(mocks.sign).not.toHaveBeenCalled();
  });
  it("rejects unpaid or refunded tickets", async () => {
    mocks.owned.mockResolvedValueOnce({ ...ticket, order: { isPaid: false } });
    expect((await GET(request(), context)).status).toBe(403);
    mocks.owned.mockResolvedValueOnce({ ...ticket, order: { isPaid: true, status: "REFUNDED" } });
    expect((await GET(request(), context)).status).toBe(403);
    expect(mocks.sign).not.toHaveBeenCalled();
  });
});

describe("ticket PDF worker", () => {
  it("limits all generation and serializes each ticket", () => {
    expect(generateTicketPdf.config.concurrency).toEqual([{ limit: 4 }, { limit: 1, key: "event.data.ticketId" }]);
  });
  it("generates once and skips a duplicate run after upload", async () => {
    mocks.store.mockImplementationOnce(async () => mocks.exists.mockResolvedValue(true));
    await run();
    await run();
    expect(mocks.build).toHaveBeenCalledTimes(1);
    expect(mocks.store).toHaveBeenCalledTimes(1);
  });
  it("propagates storage failures for retries without rendering", async () => {
    mocks.exists.mockRejectedValueOnce(new Error("Storage unavailable"));
    await expect(run()).rejects.toThrow("Storage unavailable");
    expect(mocks.build).not.toHaveBeenCalled();
  });
  it("retries failed uploads", async () => {
    mocks.store.mockRejectedValueOnce(new Error("Upload failed"));
    await expect(run()).rejects.toThrow("Upload failed");
    await expect(run()).resolves.toEqual({ ready: true });
  });
  it("does not generate for unpaid orders", async () => {
    mocks.find.mockResolvedValueOnce({ ...ticket, order: { isPaid: false } });
    expect(await run()).toEqual({ skipped: true });
    expect(mocks.build).not.toHaveBeenCalled();
  });
});
