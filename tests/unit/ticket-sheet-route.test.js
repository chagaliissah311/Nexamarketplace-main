import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ auth: vi.fn(), find: vi.fn(), build: vi.fn() }));
vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth }));
vi.mock("@/modules/ticketing", () => ({ getOrganizerTicketSheet: mocks.find }));
vi.mock("@/lib/ticketPdf", () => ({ buildTicketSheetPdf: mocks.build }));
import { GET } from "@/app/api/tickets/download/route";

const request = (query = "eventId=e1&tierId=t1") => new Request(`https://example.test/api/tickets/download?${query}`);
const tickets = [{ ticketCode: "CODE", event: { title: "Show" }, tier: { name: "Student" } }];
beforeEach(() => { vi.clearAllMocks(); mocks.auth.mockResolvedValue({ userId: "owner" }); mocks.find.mockResolvedValue(tickets); mocks.build.mockResolvedValue(new Uint8Array([37, 80, 68, 70])); });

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

it("does not silently truncate oversized requests", async () => {
  mocks.find.mockResolvedValue(Array.from({ length: 501 }, () => tickets[0]));
  const response = await GET(request());
  expect(response.status).toBe(413);
  expect(mocks.build).not.toHaveBeenCalled();
});
