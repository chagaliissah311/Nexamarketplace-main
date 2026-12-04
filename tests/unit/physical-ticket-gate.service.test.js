import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  consume: vi.fn(),
  findCheckInActor: vi.fn(),
  findTicket: vi.fn(),
  recordAudit: vi.fn(),
}));

vi.mock("@/modules/ticketing/ticketing.repository.js", () => ({
  consumeTicket: mocks.consume,
  createPhysicalTicketBatch: vi.fn(),
  deleteOrganizerPhysicalTicketRecord: vi.fn(),
  findCheckInActor: mocks.findCheckInActor,
  findEventForPhysicalIssuance: vi.fn(),
  findEventOperations: vi.fn(),
  findEventTicketSheet: vi.fn(),
  findOrganizerTicket: vi.fn(),
  findOwnedTicket: vi.fn(),
  findPhysicalTicketBatch: vi.fn(),
  findPhysicalTicketBatchByRequest: vi.fn(),
  findTicketForCheckIn: mocks.findTicket,
  findTicketRecipient: vi.fn(),
  markPhysicalTicketBatchReady: vi.fn(),
  markPhysicalTicketCashPaidRecord: vi.fn(),
  markTicketResent: vi.fn(),
  readAdminTickets: vi.fn(),
  recordPhysicalTicketScanAudit: mocks.recordAudit,
  transferTicket: vi.fn(),
  voidPhysicalTicketBatchRecord: vi.fn(),
  voidPhysicalTicketRecord: vi.fn(),
}));
vi.mock("@/lib/ticketEmail", () => ({ sendTicketEmail: vi.fn() }));
vi.mock("@/lib/ticketQr", () => ({ createTicketQrCode: vi.fn() }));

import { checkInTicket } from "@/modules/ticketing/ticketing.service.js";

const baseTicket = (overrides = {}) => ({
  id: "ticket-1",
  ticketCode: "LEGACY-CODE",
  shortCode: "CGT-ABCD-EFGH",
  status: "ACTIVE",
  paymentStatus: "PAID",
  voidedAt: null,
  physicalBatchId: "batch-1",
  physicalBatch: { batchNumber: 3, voidedAt: null },
  eventId: "event-1",
  event: { store: { userId: "organizer-1" }, staff: [] },
  checkIn: null,
  tier: { name: "Regular" },
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("PHYSICAL_TICKETS_ENABLED", "true");
  mocks.findCheckInActor.mockResolvedValue({ role: "ORGANIZER" });
  mocks.consume.mockResolvedValue({ id: "checkin-1" });
});

afterEach(() => vi.unstubAllEnvs());

describe("physical ticket gate service", () => {
  it("accepts a raw short code with or without dashes", async () => {
    mocks.findTicket.mockResolvedValue(baseTicket());

    await checkInTicket("organizer-1", "CGTABCDEFGH", "event-1");
    await checkInTicket("organizer-1", "CGT-ABCD-EFGH", "event-1");

    expect(mocks.findTicket).toHaveBeenNthCalledWith(1, "CGT-ABCD-EFGH", "organizer-1");
    expect(mocks.findTicket).toHaveBeenNthCalledWith(2, "CGT-ABCD-EFGH", "organizer-1");
  });

  it("accepts a public /t short-code URL", async () => {
    mocks.findTicket.mockResolvedValue(baseTicket());
    await checkInTicket("organizer-1", "https://nexaafriqa.com/t/cgt-abcd-efgh", "event-1");
    expect(mocks.findTicket).toHaveBeenCalledWith("CGT-ABCD-EFGH", "organizer-1");
  });

  it("refuses UNPAID and PENDING tickets and audits them", async () => {
    for (const paymentStatus of ["UNPAID", "PENDING"]) {
      mocks.findTicket.mockResolvedValueOnce(baseTicket({ paymentStatus }));
      await expect(checkInTicket("organizer-1", "CGT-ABCD-EFGH", "event-1"))
        .rejects.toThrow("TICKET_UNPAID");
    }
    expect(mocks.recordAudit).toHaveBeenCalledTimes(2);
    expect(mocks.recordAudit).toHaveBeenCalledWith("CGT-ABCD-EFGH", "SCAN_UNPAID", "organizer-1");
  });

  it("refuses VOID tickets", async () => {
    mocks.findTicket.mockResolvedValueOnce(baseTicket({ paymentStatus: "VOID" }));
    await expect(checkInTicket("organizer-1", "CGT-ABCD-EFGH", "event-1"))
      .rejects.toThrow("TICKET_VOIDED");
    expect(mocks.recordAudit).toHaveBeenCalledWith("CGT-ABCD-EFGH", "SCAN_VOIDED", "organizer-1");
  });

  it("returns the existing check-in time for a second paid scan", async () => {
    const checkedInAt = new Date("2026-12-03T18:00:00.000Z");
    mocks.findTicket.mockResolvedValueOnce(baseTicket({
      checkIn: { checkedInAt, checkedInBy: "organizer-1" },
    }));

    await expect(checkInTicket("organizer-1", "CGT-ABCD-EFGH", "event-1"))
      .resolves.toMatchObject({ alreadyUsed: true, checkedInAt });
    expect(mocks.consume).not.toHaveBeenCalled();
    expect(mocks.recordAudit).toHaveBeenCalledWith("CGT-ABCD-EFGH", "SCAN_ALREADY_USED", "organizer-1");
  });

  it("preserves the legacy NULL-payment gate path", async () => {
    vi.stubEnv("PHYSICAL_TICKETS_ENABLED", "false");
    const legacy = baseTicket({ paymentStatus: null, shortCode: null, status: "ACTIVE" });
    mocks.findTicket.mockResolvedValueOnce(legacy);

    await checkInTicket("organizer-1", "LEGACY-CODE", "event-1");

    expect(mocks.consume).toHaveBeenCalledWith(legacy, "organizer-1");
  });

  it("audits malformed or unknown codes as invalid", async () => {
    mocks.findTicket.mockResolvedValueOnce(null);
    await expect(checkInTicket("organizer-1", "CGT-ABCD-EFGH", "event-1"))
      .rejects.toThrow("TICKET_NOT_FOUND");
    expect(mocks.recordAudit).toHaveBeenCalledWith("CGT-ABCD-EFGH", "SCAN_INVALID", "organizer-1");
  });
});
