import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findActor: vi.fn(),
  findTicket: vi.fn(),
  verify: vi.fn(),
}));

vi.mock("@/modules/ticketing/ticketing.repository.js", () => ({
  consumeTicket: vi.fn(),
  createPhysicalTicketBatch: vi.fn(),
  deleteOrganizerPhysicalTicketRecord: vi.fn(),
  findCheckInActor: mocks.findActor,
  findEventForPhysicalIssuance: vi.fn(),
  findEventOperations: vi.fn(),
  findEventTicketSheet: vi.fn(),
  findOrganizerTicket: vi.fn(),
  findOwnedTicket: vi.fn(),
  findPhysicalTicketBatch: vi.fn(),
  findPhysicalTicketBatchByRequest: vi.fn(),
  findPhysicalTicketForRecheck: mocks.findTicket,
  findTicketForCheckIn: vi.fn(),
  findTicketRecipient: vi.fn(),
  markPhysicalTicketBatchReady: vi.fn(),
  markPhysicalTicketCashPaidRecord: vi.fn(),
  markTicketResent: vi.fn(),
  readAdminTickets: vi.fn(),
  readPhysicalTicketMoneyReport: vi.fn(),
  recordPhysicalTicketScanAudit: vi.fn(),
  transferTicket: vi.fn(),
  voidPhysicalTicketBatchRecord: vi.fn(),
  voidPhysicalTicketRecord: vi.fn(),
}));
vi.mock("@/lib/ticketEmail", () => ({ sendTicketEmail: vi.fn() }));
vi.mock("@/lib/ticketQr", () => ({ createTicketQrCode: vi.fn() }));
vi.mock("@/modules/ticketing/physical-ticket-payments.service.js", () => ({
  verifyPhysicalTicketPaymentAttempt: mocks.verify,
}));

import { recheckPhysicalTicketPayment } from "@/modules/ticketing/ticketing.service.js";

const pendingTicket = (overrides = {}) => ({
  id: "ticket-1",
  shortCode: "CGT-ABCD-EFGH",
  paymentStatus: "PENDING",
  voidedAt: null,
  event: { store: { userId: "organizer-1" }, staff: [] },
  physicalBatch: { tierPriceKes: "300.00", voidedAt: null, status: "READY" },
  physicalPaymentAttempts: [{ id: "attempt-1", status: "QUEUED" }],
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("PHYSICAL_TICKETS_ENABLED", "true");
  mocks.findActor.mockResolvedValue({ role: "ORGANIZER" });
  mocks.findTicket.mockResolvedValue(pendingTicket());
  mocks.verify.mockResolvedValue({ handled: true, settled: true, status: "SUCCESS" });
});

afterEach(() => vi.unstubAllEnvs());

describe("recheckPhysicalTicketPayment", () => {
  it("authorizes the event owner and verifies the latest active attempt", async () => {
    await expect(recheckPhysicalTicketPayment("organizer-1", "ticket-1"))
      .resolves.toMatchObject({ settled: true, status: "SUCCESS" });
    expect(mocks.verify).toHaveBeenCalledWith("attempt-1");
  });

  it("allows an active event staff member", async () => {
    mocks.findTicket.mockResolvedValueOnce(pendingTicket({
      event: { store: { userId: "another-owner" }, staff: [{ id: "staff-assignment-1" }] },
    }));
    await expect(recheckPhysicalTicketPayment("staff-1", "ticket-1"))
      .resolves.toMatchObject({ settled: true });
  });

  it("rejects users without event authorization", async () => {
    mocks.findTicket.mockResolvedValueOnce(pendingTicket({
      event: { store: { userId: "another-owner" }, staff: [] },
    }));
    await expect(recheckPhysicalTicketPayment("stranger", "ticket-1"))
      .rejects.toThrow("TICKET_FORBIDDEN");
    expect(mocks.verify).not.toHaveBeenCalled();
  });

  it("only rechecks pending tickets with an active attempt", async () => {
    mocks.findTicket.mockResolvedValueOnce(pendingTicket({ paymentStatus: "UNPAID" }));
    await expect(recheckPhysicalTicketPayment("organizer-1", "ticket-1"))
      .rejects.toThrow("PHYSICAL_TICKET_NOT_PENDING");

    mocks.findTicket.mockResolvedValueOnce(pendingTicket({ physicalPaymentAttempts: [] }));
    await expect(recheckPhysicalTicketPayment("organizer-1", "ticket-1"))
      .rejects.toThrow("TICKET_PAYMENT_ATTEMPT_NOT_FOUND");
    expect(mocks.verify).not.toHaveBeenCalled();
  });

  it("does not recheck an already paid ticket", async () => {
    mocks.findTicket.mockResolvedValueOnce(pendingTicket({ paymentStatus: "PAID" }));
    await expect(recheckPhysicalTicketPayment("organizer-1", "ticket-1"))
      .resolves.toMatchObject({ settled: true, status: "SUCCESS" });
    expect(mocks.verify).not.toHaveBeenCalled();
  });

  it("refuses requests while the feature flag is off", async () => {
    vi.stubEnv("PHYSICAL_TICKETS_ENABLED", "false");
    await expect(recheckPhysicalTicketPayment("organizer-1", "ticket-1"))
      .rejects.toThrow("PHYSICAL_TICKETS_DISABLED");
    expect(mocks.findTicket).not.toHaveBeenCalled();
  });
});
