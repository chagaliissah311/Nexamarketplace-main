import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  findActor: vi.fn(),
  findBatch: vi.fn(),
  findEvent: vi.fn(),
  findByRequest: vi.fn(),
  createQr: vi.fn(),
}));

vi.mock("@/modules/ticketing/ticketing.repository.js", () => ({
  createPhysicalTicketBatch: mocks.create,
  deleteOrganizerPhysicalTicketRecord: vi.fn(),
  findCheckInActor: mocks.findActor,
  findEventForPhysicalIssuance: mocks.findEvent,
  findEventOperations: vi.fn(),
  findEventTicketSheet: vi.fn(),
  findOrganizerTicket: vi.fn(),
  findOwnedTicket: vi.fn(),
  findPhysicalTicketBatch: mocks.findBatch,
  findPhysicalTicketBatchByRequest: mocks.findByRequest,
  findTicketForCheckIn: vi.fn(),
  findTicketRecipient: vi.fn(),
  markPhysicalTicketBatchReady: vi.fn(),
  markTicketResent: vi.fn(),
  readAdminTickets: vi.fn(),
  transferTicket: vi.fn(),
}));
vi.mock("@/lib/ticketEmail", () => ({ sendTicketEmail: vi.fn() }));
vi.mock("@/lib/ticketQr", () => ({ createTicketQrCode: mocks.createQr }));
import { preparePhysicalTicketBatch } from "@/modules/ticketing/ticketing.service.js";

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("PHYSICAL_TICKETS_ENABLED", "false");
  mocks.findEvent.mockResolvedValue({ id: "event1", store: { userId: "organizer1" } });
  mocks.findActor.mockResolvedValue({ role: "ORGANIZER" });
  mocks.findByRequest.mockResolvedValue(null);
  mocks.createQr.mockResolvedValue("legacy-qr");
  mocks.create.mockResolvedValue({ id: "batch1" });
});

afterEach(() => vi.unstubAllEnvs());

describe("preparePhysicalTicketBatch", () => {
  it("preserves the existing issuance arguments when the feature flag is off", async () => {
    await preparePhysicalTicketBatch("organizer1", {
      eventId: "event1",
      tierId: "tier1",
      quantity: 1,
      requestId: "request-1234567890",
    });

    const options = mocks.create.mock.calls[0][0];
    expect(options).toMatchObject({
      eventId: "event1",
      tierId: "tier1",
      actorId: "organizer1",
      quantity: 1,
      requestId: "request-1234567890",
      tickets: [expect.objectContaining({ qrCode: "legacy-qr" })],
    });
    expect(options).not.toHaveProperty("payFirst");
    expect(options.tickets[0]).not.toHaveProperty("shortCode");
    expect(options.tickets[0]).not.toHaveProperty("paymentStatus");
  });

  it("adds unique pay-first codes and issuance metadata when enabled", async () => {
    vi.stubEnv("PHYSICAL_TICKETS_ENABLED", "true");

    await preparePhysicalTicketBatch("organizer1", {
      eventId: "event1",
      tierId: "tier1",
      quantity: 3,
      requestId: "request-1234567890",
      label: "Desk",
      sellerId: "seller1",
      payFirst: true,
    });

    const options = mocks.create.mock.calls[0][0];
    expect(options).toMatchObject({ payFirst: true, label: "Desk", sellerId: "seller1" });
    const codes = options.tickets.map((ticket) => ticket.shortCode);
    expect(new Set(codes).size).toBe(3);
    expect(codes.every((code) => /^CGT-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/.test(code))).toBe(true);
  });

  it("keeps the legacy batch mode when called without the pay-first option, even when enabled", async () => {
    vi.stubEnv("PHYSICAL_TICKETS_ENABLED", "true");

    await preparePhysicalTicketBatch("organizer1", {
      eventId: "event1",
      tierId: "tier1",
      quantity: 1,
      requestId: "request-1234567890",
    });

    expect(mocks.create.mock.calls[0][0]).not.toHaveProperty("payFirst", true);
    expect(mocks.create.mock.calls[0][0].tickets[0]).not.toHaveProperty("shortCode");
  });

  it("does not allow pay-first issuance when the feature flag is off", async () => {
    await expect(preparePhysicalTicketBatch("organizer1", {
      eventId: "event1",
      tierId: "tier1",
      quantity: 1,
      requestId: "request-1234567890",
      payFirst: true,
    })).rejects.toThrow("PHYSICAL_TICKETS_DISABLED");
    expect(mocks.create).not.toHaveBeenCalled();
  });
});
