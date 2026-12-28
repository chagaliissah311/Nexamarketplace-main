import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findCheckInActor: vi.fn(), findEventOperations: vi.fn(), findEventTicketSheet: vi.fn(), findOrganizerTicket: vi.fn(),
}));
vi.mock("@/modules/ticketing/ticketing.repository.js", () => ({
  consumeTicket: vi.fn(), findCheckInActor: mocks.findCheckInActor, findEventOperations: mocks.findEventOperations,
  findEventTicketSheet: mocks.findEventTicketSheet, findOrganizerTicket: mocks.findOrganizerTicket,
  findOwnedTicket: vi.fn(), findTicketForCheckIn: vi.fn(), findTicketRecipient: vi.fn(), markTicketResent: vi.fn(), readAdminTickets: vi.fn(), transferTicket: vi.fn(),
}));
vi.mock("@/lib/ticketEmail", () => ({ sendTicketEmail: vi.fn() }));
vi.mock("@/lib/ticketQr", () => ({ createTicketQrCode: vi.fn() }));
import { getOrganizerTicket, getOrganizerTicketSheet } from "@/modules/ticketing/ticketing.service.js";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.findCheckInActor.mockResolvedValue({ role: "ORGANIZER" });
  mocks.findEventOperations.mockResolvedValue([{ id: "e1", store: { userId: "organizer" }, staff: [], ticketTiers: [], _count: { tickets: 1, checkIns: 0 } }, { role: "ORGANIZER" }, []]);
  mocks.findEventTicketSheet.mockResolvedValue([{ ticketCode: "CODE" }]);
  mocks.findOrganizerTicket.mockResolvedValue({ ticketCode: "CODE", event: { store: { userId: "organizer" }, staff: [] }, order: { isPaid: true, status: "PAID" } });
});

it("authorizes the event before querying printable tickets", async () => {
  await expect(getOrganizerTicketSheet("buyer", "e1", "tier1")).rejects.toThrow("TICKET_FORBIDDEN");
  expect(mocks.findEventTicketSheet).not.toHaveBeenCalled();
});

it("allows event owners to download a tier sheet and paid individual ticket", async () => {
  expect(await getOrganizerTicketSheet("organizer", "e1", "tier1")).toEqual([{ ticketCode: "CODE" }]);
  expect(await getOrganizerTicket("organizer", "CODE")).toMatchObject({ ticketCode: "CODE" });
});

it("allows active event staff but denies refunded individual tickets", async () => {
  mocks.findEventOperations.mockResolvedValue([{ id: "e1", store: { userId: "organizer" }, staff: [{ id: "staff" }], ticketTiers: [], _count: { tickets: 1, checkIns: 0 } }, { role: "STAFF" }, []]);
  expect(await getOrganizerTicketSheet("staff-user", "e1", "tier1")).toEqual([{ ticketCode: "CODE" }]);
  mocks.findOrganizerTicket.mockResolvedValueOnce({ ticketCode: "CODE", event: { store: { userId: "organizer" }, staff: [] }, order: { isPaid: true, status: "REFUNDED" } });
  await expect(getOrganizerTicket("organizer", "CODE")).rejects.toThrow("TICKET_NOT_DOWNLOADABLE");
});
