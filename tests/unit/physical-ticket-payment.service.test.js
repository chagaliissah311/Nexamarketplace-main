import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  db: {
    $transaction: vi.fn(),
    ticket: { findUnique: vi.fn() },
    physicalTicketPaymentAttempt: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
  },
  getStatus: vi.fn(),
  initiate: vi.fn(),
  captureMessage: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ default: mocks.db }));
vi.mock("@/lib/payhero", () => ({
  getPayHeroTransactionStatus: mocks.getStatus,
  initiatePayHeroPayment: mocks.initiate,
  validatePayHeroPayment: ({ amount, phone }) => {
    if (Number(amount) < 10) throw new Error("PayHero STK Push requires an amount of at least KES 10.");
    const value = String(phone).replace(/[\s-]/g, "");
    const normalizedPhone = /^0[17]\d{8}$/.test(value)
      ? `254${value.slice(1)}`
      : value.startsWith("+254")
        ? value.slice(1)
        : value;
    if (!/^254[17]\d{8}$/.test(normalizedPhone)) throw new Error("Enter a valid Kenyan M-Pesa phone number.");
    return { normalizedPhone };
  },
}));
vi.mock("@/lib/sentry", () => ({ captureMessage: mocks.captureMessage }));
import {
  createPhysicalTicketPaymentAttempt,
  getPhysicalTicketPublicSummary,
  initiatePhysicalTicketPayment,
  readPhysicalTicketPayHeroPayload,
  reconcileStalePhysicalTicketPayments,
  storePhysicalTicketCallback,
  verifyPhysicalTicketPaymentAttempt,
} from "@/modules/ticketing/physical-ticket-payments.service.js";

const ticket = {
  id: "ticket-1",
  ticketCode: "LEGACY-CODE",
  shortCode: "CGT-ABCD-EFGH",
  paymentStatus: "UNPAID",
  paymentMethod: null,
  paidAt: null,
  mpesaReceipt: null,
  voidedAt: null,
  status: "ACTIVE",
  physicalBatchId: "batch-1",
  physicalBatch: { batchNumber: 3, tierPriceKes: "300.00", status: "READY" },
  tier: { id: "tier-1", price: "300.00" },
};

const pendingTicket = { ...ticket, paymentStatus: "PENDING" };
const attempt = {
  id: "attempt-1",
  ticketId: "ticket-1",
  amountKes: "300.00",
  status: "QUEUED",
  payheroReference: "provider-ref-1",
  checkoutRequestId: "checkout-1",
  rawCallback: {
    status: true,
    response: {
      Amount: 300,
      CheckoutRequestID: "checkout-1",
      ExternalReference: "attempt-1",
      MpesaReceiptNumber: "receipt-1",
      ResultCode: 0,
      Status: "Success",
    },
  },
  ticket: pendingTicket,
};

function createTx(overrides = {}) {
  return {
    $queryRaw: vi.fn().mockResolvedValue([{ id: ticket.id }]),
    ticket: { findUnique: vi.fn().mockResolvedValue(ticket), updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    physicalTicketPaymentAttempt: {
      findUnique: vi.fn().mockResolvedValue(attempt),
      findFirst: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({ id: "attempt-1" }),
      update: vi.fn().mockResolvedValue({}),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    physicalTicketAudit: { create: vi.fn().mockResolvedValue({}) },
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.db.$transaction.mockImplementation((work) => work(createTx()));
  mocks.db.ticket.findUnique.mockResolvedValue(ticket);
  mocks.db.physicalTicketPaymentAttempt.findUnique.mockResolvedValue(attempt);
  mocks.db.physicalTicketPaymentAttempt.findFirst.mockResolvedValue(null);
  mocks.db.physicalTicketPaymentAttempt.update.mockResolvedValue({});
  mocks.db.physicalTicketPaymentAttempt.updateMany.mockResolvedValue({ count: 1 });
  mocks.db.physicalTicketPaymentAttempt.findMany.mockResolvedValue([]);
  mocks.initiate.mockResolvedValue({ reference: "provider-ref-1", CheckoutRequestID: "checkout-1" });
  mocks.getStatus.mockResolvedValue({
    success: true,
    status: "SUCCESS",
    reference: "provider-ref-1",
    provider_reference: "receipt-1",
    Amount: 300,
  });
});

describe("physical ticket PayHero payload parsing", () => {
  it("reads callback fields from PayHero's documented response envelope", () => {
    expect(readPhysicalTicketPayHeroPayload(attempt.rawCallback)).toMatchObject({
      externalReference: "attempt-1",
      amount: 300,
      receipt: "receipt-1",
      status: "SUCCESS",
      resultCode: 0,
      checkoutRequestId: "checkout-1",
    });
  });
});

describe("physical ticket public lookup", () => {
  it("returns only public ticket and event details with the saved venue unchanged", async () => {
    const storedVenue = "Forestry Grounds, University of Eldoret Main Campus";
    mocks.db.ticket.findUnique.mockResolvedValueOnce({
      shortCode: ticket.shortCode,
      paymentStatus: "UNPAID",
      voidedAt: null,
      physicalBatch: { tierPriceKes: "300.00", batchNumber: 3, voidedAt: null, status: "READY" },
      status: "ACTIVE",
      tier: { name: "Regular", price: "350.00" },
      event: { title: "Campus Got Talent", venue: storedVenue, startsAt: new Date("2026-12-03T16:00:00.000Z") },
    });

    await expect(getPhysicalTicketPublicSummary(ticket.shortCode)).resolves.toMatchObject({
      shortCode: ticket.shortCode,
      paymentStatus: "UNPAID",
      amountKes: 300,
      tierName: "Regular",
      event: { venue: storedVenue },
    });
    expect(mocks.db.ticket.findUnique).toHaveBeenCalledWith(expect.objectContaining({
      where: { shortCode: ticket.shortCode },
      select: expect.objectContaining({
        shortCode: true,
        paymentStatus: true,
        event: { select: { title: true, venue: true, startsAt: true } },
      }),
    }));
  });

  it("does not expose legacy tickets through public payment lookup", async () => {
    mocks.db.ticket.findUnique.mockResolvedValueOnce({ ...ticket, paymentStatus: null, physicalBatch: null });
    await expect(getPhysicalTicketPublicSummary(ticket.shortCode)).resolves.toBeNull();
    expect(mocks.db.ticket.findUnique.mock.calls[0][0].select).not.toHaveProperty("attendeeEmail");
  });
});

describe("physical ticket payment initiation", () => {
  it("normalizes the phone and persists an attempt before calling PayHero", async () => {
    const order = [];
    mocks.db.$transaction.mockImplementation(async (work) => {
      const tx = createTx({
        $queryRaw: vi.fn().mockImplementation(async () => { order.push("lock"); return [{ id: ticket.id }]; }),
        physicalTicketPaymentAttempt: {
          ...createTx().physicalTicketPaymentAttempt,
          create: vi.fn().mockImplementation(async () => { order.push("attempt"); return { id: "attempt-1" }; }),
        },
      });
      return work(tx);
    });
    mocks.initiate.mockImplementation(async (input) => { order.push("payhero"); return { reference: "provider-ref-1", CheckoutRequestID: "checkout-1" }; });

    await initiatePhysicalTicketPayment({
      shortCode: ticket.shortCode,
      phone: "0709 099 876",
      callbackUrl: "https://example.test/api/physical-tickets/payhero/callback",
    });

    expect(order.indexOf("attempt")).toBeLessThan(order.indexOf("payhero"));
    expect(mocks.initiate).toHaveBeenCalledWith(expect.objectContaining({
      amount: 300,
      phone: "254709099876",
      reference: "attempt-1",
      callbackUrl: "https://example.test/api/physical-tickets/payhero/callback",
    }));
  });

  it("rejects legacy tickets before making a provider request", async () => {
    mocks.db.ticket.findUnique.mockResolvedValueOnce({ ...ticket, paymentStatus: null, shortCode: null });
    await expect(initiatePhysicalTicketPayment({
      shortCode: ticket.shortCode,
      phone: "0709099876",
      callbackUrl: "https://example.test/callback",
    })).rejects.toThrow("PHYSICAL_TICKET_NOT_PAY_FIRST");
    expect(mocks.initiate).not.toHaveBeenCalled();
  });

  it("rejects an active attempt younger than 90 seconds", async () => {
    mocks.db.$transaction.mockImplementation((work) => work(createTx({
      physicalTicketPaymentAttempt: {
        ...createTx().physicalTicketPaymentAttempt,
        findFirst: vi.fn().mockResolvedValue({ id: "recent-attempt" }),
      },
    })));
    await expect(createPhysicalTicketPaymentAttempt({
      ticketId: ticket.id,
      phone: "254709099876",
    })).rejects.toThrow("PHYSICAL_TICKET_PAYMENT_PENDING");
  });
});

describe("physical ticket callback verification", () => {
  it("stores an unknown callback nowhere and reports it as unhandled", async () => {
    mocks.db.physicalTicketPaymentAttempt.findUnique.mockResolvedValueOnce(null);
    await expect(storePhysicalTicketCallback({ response: { ExternalReference: "unknown" } }))
      .resolves.toMatchObject({ handled: false, reason: "UNKNOWN_REFERENCE" });
    expect(mocks.db.physicalTicketPaymentAttempt.update).not.toHaveBeenCalled();
  });

  it("does not mutate callbacks after a ticket is already paid", async () => {
    mocks.db.physicalTicketPaymentAttempt.findUnique.mockResolvedValueOnce({
      id: attempt.id,
      status: "QUEUED",
      ticket: { paymentStatus: "PAID" },
    });
    await expect(storePhysicalTicketCallback({ response: { ExternalReference: attempt.id } }))
      .resolves.toMatchObject({ handled: true, attemptId: attempt.id, alreadyPaid: true });
    expect(mocks.db.physicalTicketPaymentAttempt.update).not.toHaveBeenCalled();
  });

  it("retains callbacks for attempts detached from deleted tickets", async () => {
    mocks.db.physicalTicketPaymentAttempt.findUnique.mockResolvedValueOnce({
      id: attempt.id,
      status: "QUEUED",
      payheroReference: attempt.payheroReference,
      ticket: null,
    });

    await expect(storePhysicalTicketCallback({ response: { ExternalReference: attempt.id } }))
      .resolves.toMatchObject({ handled: true, attemptId: attempt.id });
    expect(mocks.db.physicalTicketPaymentAttempt.update).toHaveBeenCalledWith({
      where: { id: attempt.id },
      data: { rawCallback: { response: { ExternalReference: attempt.id } } },
    });
  });

  it("ignores a callback with a different PayHero reference", async () => {
    mocks.db.physicalTicketPaymentAttempt.findUnique.mockResolvedValueOnce({ id: attempt.id, status: "QUEUED", payheroReference: attempt.payheroReference, ticket: { paymentStatus: "PENDING" } });
    await expect(storePhysicalTicketCallback({ response: { ExternalReference: attempt.id, reference: "forged-ref" } }))
      .resolves.toMatchObject({ handled: false, reason: "PAYHERO_REFERENCE_MISMATCH" });
    expect(mocks.db.physicalTicketPaymentAttempt.update).not.toHaveBeenCalled();
  });

  it("settles only after status success, matching amount, callback reference, and receipt", async () => {
    const tx = createTx();
    mocks.db.$transaction.mockImplementation((work) => work(tx));

    await expect(verifyPhysicalTicketPaymentAttempt(attempt.id)).resolves.toMatchObject({ settled: true });

    expect(mocks.getStatus).toHaveBeenCalledWith(attempt.payheroReference);
    expect(tx.ticket.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: ticket.id, paymentStatus: "PENDING", voidedAt: null },
      data: expect.objectContaining({ paymentStatus: "PAID", paymentMethod: "MPESA", mpesaReceipt: "receipt-1" }),
    }));
    expect(tx.physicalTicketAudit.create).toHaveBeenCalledTimes(2);
    expect(tx.physicalTicketAudit.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        meta: expect.objectContaining({
          ticketCode: "LEGACY-CODE",
          shortCode: "CGT-ABCD-EFGH",
          batchNumber: 3,
        }),
      }),
    }));
  });

  it("does not settle a retained payment attempt after its ticket was deleted", async () => {
    mocks.db.physicalTicketPaymentAttempt.findUnique.mockResolvedValueOnce({
      ...attempt,
      ticketId: null,
      ticket: null,
    });

    await expect(verifyPhysicalTicketPaymentAttempt(attempt.id)).resolves.toMatchObject({
      handled: true,
      settled: false,
      status: "TICKET_MISSING",
    });
    expect(mocks.getStatus).not.toHaveBeenCalled();
    expect(mocks.db.$transaction).not.toHaveBeenCalled();
  });

  it("does not settle when status amount differs from the saved ticket price", async () => {
    mocks.getStatus.mockResolvedValueOnce({ success: true, status: "SUCCESS", reference: "provider-ref-1", Amount: 100, provider_reference: "receipt-1" });
    await expect(verifyPhysicalTicketPaymentAttempt(attempt.id)).resolves.toMatchObject({
      settled: false,
      status: "AMOUNT_MISMATCH",
    });
    expect(mocks.db.$transaction).not.toHaveBeenCalled();
  });

  it("does not settle when a forged successful callback conflicts with a non-success status", async () => {
    mocks.getStatus.mockResolvedValueOnce({ success: false, status: "PENDING", reference: "provider-ref-1" });
    await expect(verifyPhysicalTicketPaymentAttempt(attempt.id)).resolves.toMatchObject({ settled: false, status: "PENDING" });
    expect(mocks.db.$transaction).not.toHaveBeenCalled();
  });

  it("accepts status success with matching amount and prefers the status receipt", async () => {
    const tx = createTx();
    mocks.db.$transaction.mockImplementation((work) => work(tx));
    mocks.getStatus.mockResolvedValueOnce({ success: true, status: "SUCCESS", reference: "provider-ref-1", Amount: 300, MpesaReceiptNumber: "status-receipt" });
    await expect(verifyPhysicalTicketPaymentAttempt(attempt.id)).resolves.toMatchObject({ settled: true });
    expect(mocks.getStatus).toHaveBeenCalledWith("provider-ref-1");
    expect(tx.ticket.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ mpesaReceipt: "status-receipt" }) }));
  });

  it("accepts status success without amount using the server-computed price", async () => {
    mocks.db.$transaction.mockImplementation((work) => work(createTx()));
    mocks.db.physicalTicketPaymentAttempt.findUnique.mockResolvedValueOnce({
      ...attempt,
      rawCallback: { response: { Amount: 999, ExternalReference: "attempt-1", MpesaReceiptNumber: "callback-receipt", Status: "Failed" } },
    });
    mocks.getStatus.mockResolvedValueOnce({ success: true, status: "SUCCESS", reference: "provider-ref-1", provider_reference: "status-receipt" });
    await expect(verifyPhysicalTicketPaymentAttempt(attempt.id)).resolves.toMatchObject({ settled: true });
  });

  it("does not pay a second ticket with a duplicate receipt and alerts without personal data", async () => {
    const tx = createTx({ physicalTicketPaymentAttempt: {
      ...createTx().physicalTicketPaymentAttempt,
      findFirst: vi.fn().mockResolvedValue({ id: "another-attempt" }),
    } });
    mocks.db.$transaction.mockImplementation((work) => work(tx));
    await expect(verifyPhysicalTicketPaymentAttempt(attempt.id)).resolves.toMatchObject({ settled: false, status: "RECEIPT_ALREADY_USED" });
    expect(tx.ticket.updateMany).not.toHaveBeenCalled();
    expect(mocks.captureMessage).toHaveBeenCalledWith("Duplicate physical ticket payment receipt detected", "error", { source: "physical-ticket-payment-verification" });
  });

  it("handles the unique receipt constraint race without paying", async () => {
    const conflict = Object.assign(new Error("unique receipt"), { code: "P2002" });
    mocks.db.$transaction.mockRejectedValueOnce(conflict);
    await expect(verifyPhysicalTicketPaymentAttempt(attempt.id)).resolves.toMatchObject({ settled: false, status: "RECEIPT_ALREADY_USED" });
    expect(mocks.captureMessage).toHaveBeenCalledWith("Duplicate physical ticket payment receipt constraint hit", "error", { source: "physical-ticket-payment-verification" });
  });

  it("does not settle unless PayHero independently confirms success", async () => {
    mocks.getStatus.mockResolvedValueOnce({ success: false, status: "FAILED", reference: "provider-ref-1" });
    const tx = createTx();
    mocks.db.$transaction.mockImplementation((work) => work(tx));
    await expect(verifyPhysicalTicketPaymentAttempt(attempt.id)).resolves.toMatchObject({
      settled: false,
      status: "FAILED",
    });
    expect(tx.ticket.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: { paymentStatus: "UNPAID" },
    }));
  });

  it("does not process a successful attempt twice", async () => {
    mocks.db.physicalTicketPaymentAttempt.findUnique.mockResolvedValueOnce({
      ...attempt,
      status: "SUCCESS",
      ticket: { ...ticket, paymentStatus: "PAID" },
    });
    await expect(verifyPhysicalTicketPaymentAttempt(attempt.id)).resolves.toMatchObject({ alreadyPaid: true });
    expect(mocks.db.$transaction).not.toHaveBeenCalled();
  });

  it("leaves an attempt pending when the provider status endpoint reports it as queued", async () => {
    mocks.getStatus.mockResolvedValueOnce({ success: false, status: "QUEUED", reference: "provider-ref-1" });
    await expect(verifyPhysicalTicketPaymentAttempt(attempt.id)).resolves.toMatchObject({
      settled: false,
      status: "QUEUED",
    });
    expect(mocks.db.$transaction).not.toHaveBeenCalled();
  });

  it("reconciles at most ten queued attempts per bounded run", async () => {
    const now = new Date();
    mocks.db.physicalTicketPaymentAttempt.findMany.mockResolvedValueOnce([
      { id: "attempt-1", createdAt: new Date(now.getTime() - 3 * 60_000) },
    ]);
    mocks.db.physicalTicketPaymentAttempt.findUnique.mockResolvedValueOnce(attempt);
    await expect(reconcileStalePhysicalTicketPayments({ now, take: 100 })).resolves.toMatchObject({
      checked: 1,
      hasMore: false,
    });
    expect(mocks.db.physicalTicketPaymentAttempt.findMany).toHaveBeenCalledWith(expect.objectContaining({ take: 10 }));
  });

  it("settles an old queued attempt when PayHero confirms success before considering timeout", async () => {
    const now = new Date();
    const tx = createTx();
    mocks.db.$transaction.mockImplementation((work) => work(tx));
    mocks.db.physicalTicketPaymentAttempt.findMany.mockResolvedValueOnce([
      { id: attempt.id, createdAt: new Date(now.getTime() - 45 * 60_000) },
    ]);

    await expect(reconcileStalePhysicalTicketPayments({ now })).resolves.toMatchObject({
      checked: 1,
      hasMore: false,
    });

    expect(mocks.getStatus).toHaveBeenCalledWith(attempt.payheroReference);
    expect(tx.ticket.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ paymentStatus: "PAID", paymentMethod: "MPESA" }),
    }));
    expect(tx.physicalTicketPaymentAttempt.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: "SUCCESS" }),
    }));
    expect(tx.physicalTicketPaymentAttempt.updateMany).not.toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: "TIMEOUT" }),
    }));
  });
});
