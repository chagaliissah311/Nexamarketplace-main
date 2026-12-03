import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(), find: vi.fn(), build: vi.fn(), prepare: vi.fn(), getBatch: vi.fn(), finalize: vi.fn(),
}));
vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth }));
vi.mock("@/modules/ticketing", () => ({
  getOrganizerTicketSheet: mocks.find,
  preparePhysicalTicketBatch: mocks.prepare,
  getPhysicalTicketBatchForIssue: mocks.getBatch,
  finalizePhysicalTicketBatch: mocks.finalize,
}));
vi.mock("@/lib/ticketPdf", () => ({ buildTicketSheetPdf: mocks.build }));
import { GET, POST as legacyPost } from "@/app/api/tickets/download/route";
import { POST as createBatch } from "@/app/api/organizer/physical-tickets/batches/route.js";
const request = (query = "eventId=e1&tierId=t1") => new Request(`https://example.test/api/tickets/download?${query}`);
const postRequest = (body) => new Request("https://example.test/api/organizer/physical-tickets/batches", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
const tickets = [{ ticketCode: "CODE", event: { title: "Show" }, tier: { name: "Student" } }];
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("PHYSICAL_TICKETS_ENABLED", "false");
  mocks.auth.mockResolvedValue({ userId: "owner" });
  mocks.find.mockResolvedValue(tickets);
  mocks.build.mockResolvedValue(new Uint8Array([37, 80, 68, 70]));
});
afterEach(() => vi.unstubAllEnvs());

it("requires authentication and valid event and tier selection", async () => {
  mocks.auth.mockResolvedValueOnce({ userId: null });
  expect((await GET(request())).status).toBe(401);
  expect((await GET(request("eventId=e1"))).status).toBe(400);
  expect(mocks.find).not.toHaveBeenCalled();
});

it("returns only the owner's selected tier sheet as a private A4 PDF", async () => {
  const response = await GET(request());
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toBe("application/pdf");
  expect(response.headers.get("content-disposition")).toContain("Show-Student.pdf");
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(mocks.find).toHaveBeenCalledWith("owner", "e1", "t1");
  expect(mocks.build).toHaveBeenCalledWith(tickets);
});

it("supports 2,000 tickets and does not silently truncate larger requests", async () => {
  const twoThousand = Array.from({ length: 2000 }, (_, index) => ({ ...tickets[0], ticketCode: `CODE-${index}` }));
  mocks.find.mockResolvedValue(twoThousand);
  expect((await GET(request())).status).toBe(200);
  expect(mocks.build).toHaveBeenCalledWith(twoThousand);

  mocks.build.mockClear();
  mocks.find.mockResolvedValue([...twoThousand, { ...tickets[0], ticketCode: "CODE-2000" }]);
  const response = await GET(request());
  expect(response.status).toBe(413);
  expect(mocks.build).not.toHaveBeenCalled();
});

it("preserves the legacy PDF route when pay-first mode is off", async () => {
  const response = await createBatch(postRequest({
    eventId: "e1", tierId: "t1", quantity: 1, requestId: "request-1234567890",
  }));
  expect(response.status).toBe(307);
  expect(response.headers.get("location")).toBe("https://example.test/api/tickets/download");
  expect(mocks.build).not.toHaveBeenCalled();
});

it("keeps the existing legacy batch POST PDF behavior intact", async () => {
  mocks.prepare.mockResolvedValue({
    id: "batch1",
    status: "READY",
    tickets,
    event: { title: "Show" },
    tier: { name: "Student" },
  });
  const response = await legacyPost(new Request("https://example.test/api/tickets/download", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ eventId: "e1", tierId: "t1", quantity: 1, requestId: "request-1234567890" }),
  }));
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toBe("application/pdf");
  expect(mocks.build).toHaveBeenCalledOnce();
});

it("returns a saved pay-first batch without building a server-side PDF when enabled", async () => {
  vi.stubEnv("PHYSICAL_TICKETS_ENABLED", "true");
  const batch = {
    id: "batch2",
    batchNumber: 8,
    quantity: 510,
    status: "PREPARING",
    tierPriceKes: 300,
    tickets: [{ shortCode: "CGT-ABCD-EFGH" }],
  };
  mocks.prepare.mockResolvedValue(batch);
  mocks.finalize.mockResolvedValue({ ...batch, status: "READY" });

  const response = await createBatch(postRequest({
    eventId: "e1",
    tierId: "t1",
    quantity: 510,
    requestId: "request-1234567890",
  }));
  const payload = await response.json();

  expect(response.status).toBe(200);
  expect(payload).toEqual({
    batchId: "batch2",
    batchNumber: 8,
    quantity: 510,
    warnings: ["This batch will need to be split into smaller PDF files when downloaded."],
  });
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(mocks.finalize).toHaveBeenCalledWith("batch2");
  expect(mocks.build).not.toHaveBeenCalled();
});
