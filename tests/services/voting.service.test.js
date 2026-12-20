import { beforeEach, describe, expect, it, vi } from "vitest";

const payHeroMocks = vi.hoisted(() => ({ getPayHeroTransactionStatus: vi.fn() }));

vi.mock("@/lib/payhero", () => ({ getPayHeroTransactionStatus: payHeroMocks.getPayHeroTransactionStatus }));

vi.mock("@/lib/prisma", () => ({
  default: {
    vote: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      updateMany: vi.fn(),
      update: vi.fn(),
    },
    voteTransaction: {
      upsert: vi.fn(),
      update: vi.fn(),
    },
    voteOption: {
      findFirst: vi.fn(),
      update: vi.fn(),
    },
    voteAuditLog: {
      create: vi.fn(),
    },
    $transaction: vi.fn(async (fn) => fn({
      vote: {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        update: vi.fn().mockResolvedValue({}),
        findUnique: vi.fn(),
      },
      voteTransaction: {
        upsert: vi.fn().mockResolvedValue({ id: "txn_1" }),
        update: vi.fn().mockResolvedValue({}),
      },
      voteOption: {
        update: vi.fn().mockResolvedValue({}),
      },
      voteAuditLog: {
        create: vi.fn().mockResolvedValue({}),
        findFirst: vi.fn(),
      },
      $queryRaw: vi.fn(),
    })),
  },
}));

import { attachVotePayHeroTracking, calculateVoteTotal, finalizeCompletedVotes, getNomineeForShare, handleVotePaymentSuccess, reconcilePendingPayHeroVotesForUser } from "@/services/voting.service";
const prisma = (await import("@/lib/prisma")).default;

describe("voting service payment safeguards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    payHeroMocks.getPayHeroTransactionStatus.mockReset();
  });

  it("rejects invalid vote quantities instead of silently changing them", async () => {
    await expect(calculateVoteTotal("not-a-number")).rejects.toThrow("positive whole number");
    await expect(calculateVoteTotal(1.5)).rejects.toThrow("positive whole number");
    await expect(calculateVoteTotal(1001)).rejects.toThrow("Maximum 1000");
    await expect(calculateVoteTotal(2)).resolves.toBe(2000);
  });

  it("loads only public nominee fields for share metadata", async () => {
    const nominee = { name: "Amina Otieno", category: "MUSIC", bio: "Singer", imageUrl: "https://example.com/amina.jpg" };
    prisma.voteOption.findFirst.mockResolvedValue(nominee);

    await expect(getNomineeForShare("amina-otieno")).resolves.toEqual(nominee);
    expect(prisma.voteOption.findFirst).toHaveBeenCalledWith({
      where: { OR: [{ votingSlug: "amina-otieno" }, { id: "amina-otieno" }] },
      select: { name: true, category: true, bio: true, imageUrl: true },
    });
  });

  it("stores the PayHero provider reference for future status checks", async () => {
    await attachVotePayHeroTracking("vote_1", "VOTE-vote_1-123", "checkout-1", "provider-1");

    expect(prisma.vote.update).toHaveBeenCalledWith({
      where: { id: "vote_1" },
      data: { paymentRef: "provider-1", checkoutRequestId: "checkout-1" },
    });
  });

  it("does not count a callback whose amount or phone differs from the vote", async () => {
    prisma.vote.findMany.mockResolvedValue([{
      id: "vote_1", userId: "user_1", optionId: "option_1", pollId: "poll_1",
      phoneNumber: "254712345678", totalPrice: 1000, voteCount: 1,
      paymentStatus: "PROCESSING", paymentExpiresAt: new Date(Date.now() + 60_000),
    }]);

    const result = await handleVotePaymentSuccess({
      checkoutRequestId: "checkout_1", mpesaReceipt: "receipt_1",
      callbackAmount: 20, callbackPhone: "254712345678",
    });

    expect(result).toMatchObject({ success: false });
    expect(prisma.voteAuditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ action: "PAYMENT_VALIDATION_FAILED" }),
    }));
  });

  it("accepts a verified PayHero merchant reference distinct from its stored provider reference", async () => {
    const vote = {
      id: "vote_payhero", userId: "user_1", optionId: "option_1", pollId: "poll_1",
      phoneNumber: "254712345678", totalPrice: 1000, voteCount: 1,
      paymentStatus: "PENDING", paymentRef: "provider-ref-1", paymentMethod: "PAYHERO",
      paymentExpiresAt: new Date(Date.now() + 60_000), checkoutRequestId: "checkout-1",
    };
    prisma.vote.findMany.mockResolvedValue([vote]);

    const result = await handleVotePaymentSuccess({
      checkoutRequestId: "checkout-1",
      mpesaReceipt: "receipt-1",
      callbackAmount: 10,
      callbackPhone: "254712345678",
      expectedMerchantReference: "VOTE-vote_payhero-123",
      expectedProviderReference: "provider-ref-1",
    });

    expect(result).toMatchObject({ success: true, alreadyProcessed: false, voteCountAdded: 1 });
  });

  it("reconciles an authenticated PayHero success before returning vote history", async () => {
    const vote = {
      id: "vote_reconcile", userId: "user_1", optionId: "option_1", pollId: "poll_1",
      phoneNumber: "254712345678", totalPrice: 1000, voteCount: 1,
      paymentStatus: "PENDING", paymentRef: "provider-ref-1", paymentMethod: "PAYHERO",
      paymentExpiresAt: new Date(Date.now() - 60_000), checkoutRequestId: "checkout-1",
    };
    prisma.vote.findMany.mockResolvedValueOnce([vote]).mockResolvedValueOnce([vote]);
    payHeroMocks.getPayHeroTransactionStatus.mockResolvedValue({
      response: {
        ExternalReference: "VOTE-vote_reconcile-123",
        reference: "provider-ref-1",
        CheckoutRequestID: "checkout-1",
        Status: "SUCCESS",
        Amount: 10,
        MpesaReceiptNumber: "receipt-1",
        Phone: "254712345678",
      },
    });

    const result = await reconcilePendingPayHeroVotesForUser("user_1");

    expect(payHeroMocks.getPayHeroTransactionStatus).toHaveBeenCalledWith("provider-ref-1");
    expect(result).toMatchObject([{ success: true, alreadyProcessed: false, voteCountAdded: 1 }]);
  });

  it("leaves a PayHero vote pending when verified provider status is not successful", async () => {
    const vote = {
      id: "vote_pending", userId: "user_1", paymentRef: "provider-ref-2",
      paymentMethod: "PAYHERO", paymentStatus: "PENDING", checkoutRequestId: "checkout-2",
    };
    prisma.vote.findMany.mockResolvedValueOnce([vote]);
    payHeroMocks.getPayHeroTransactionStatus.mockResolvedValue({
      response: { ExternalReference: "VOTE-vote_pending-123", reference: "provider-ref-2", Status: "PENDING" },
    });

    const result = await reconcilePendingPayHeroVotesForUser("user_1");

    expect(result).toEqual([]);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it.each([
    ["FAILED", "FAILED"],
    ["CANCELLED", "FAILED"],
    ["EXPIRED", "EXPIRED"],
  ])("maps verified PayHero %s status to %s", async (providerStatus, expectedStatus) => {
    const vote = {
      id: `vote_${providerStatus.toLowerCase()}`, userId: "user_1", paymentRef: "provider-terminal",
      paymentMethod: "PAYHERO", paymentStatus: "PROCESSING", checkoutRequestId: "checkout-terminal",
    };
    prisma.vote.findMany.mockResolvedValueOnce([vote]);
    prisma.vote.findUnique.mockResolvedValue(vote);
    payHeroMocks.getPayHeroTransactionStatus.mockResolvedValue({
      response: {
        ExternalReference: `VOTE-${vote.id}-123`,
        reference: "provider-terminal",
        Status: providerStatus,
      },
    });
    const voteUpdateMany = vi.fn().mockResolvedValue({ count: 1 });
    const voteAuditLogCreate = vi.fn();
    prisma.$transaction.mockImplementationOnce((callback) => callback({
      vote: { updateMany: voteUpdateMany },
      voteTransaction: { update: vi.fn() },
      voteAuditLog: { create: voteAuditLogCreate },
    }));

    const result = await reconcilePendingPayHeroVotesForUser("user_1");

    expect(result).toMatchObject([{ success: true }]);
    expect(voteUpdateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: { paymentStatus: expectedStatus },
    }));
    expect(voteAuditLogCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ paymentStatus: expectedStatus }),
    }));
  });

  it("ignores a successful provider lookup bound to another vote reference", async () => {
    const vote = {
      id: "vote_expected", userId: "user_1", paymentRef: "provider-ref-3",
      paymentMethod: "PAYHERO", paymentStatus: "PROCESSING", checkoutRequestId: "checkout-3",
    };
    prisma.vote.findMany.mockResolvedValueOnce([vote]);
    payHeroMocks.getPayHeroTransactionStatus.mockResolvedValue({
      response: {
        ExternalReference: "VOTE-vote_other-123",
        reference: "provider-ref-3",
        Status: "SUCCESS",
        Amount: 10,
        MpesaReceiptNumber: "receipt-3",
        Phone: "254712345678",
      },
    });

    const result = await reconcilePendingPayHeroVotesForUser("user_1");

    expect(result).toEqual([]);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("matches a recent pending vote by amount and phone when checkout ids drift", async () => {
    prisma.vote.findMany.mockResolvedValue([]);
    prisma.vote.updateMany.mockResolvedValue({ count: 1 });
    prisma.voteTransaction.upsert.mockResolvedValue({ id: "txn_1" });
    prisma.voteOption.update.mockResolvedValue({});
    prisma.voteAuditLog.create.mockResolvedValue({});

    const fetchFallback = async () => [{
      id: "vote_2", userId: "user_2", optionId: "option_2", pollId: "poll_2",
      phoneNumber: "254712345678", totalPrice: 1000, voteCount: 1,
      paymentStatus: "PENDING", paymentExpiresAt: new Date(Date.now() + 60_000),
      transaction: null,
      option: { id: "option_2" },
    }];

    prisma.vote.findMany.mockImplementationOnce(() => Promise.resolve([])).mockImplementationOnce(() => fetchFallback());

    const result = await handleVotePaymentSuccess({
      checkoutRequestId: "checkout_drifted", mpesaReceipt: "receipt_2",
      callbackAmount: 10, callbackPhone: "254712345678",
    });

    expect(result.success).toBe(true);
    expect(result.alreadyProcessed).toBe(false);
    expect(result.voteCountAdded).toBe(1);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it("does not count a duplicate success callback twice", async () => {
    const completedVote = {
      id: "vote_duplicate", userId: "user_1", optionId: "option_1", pollId: "poll_1",
      phoneNumber: "254712345678", totalPrice: 1000, voteCount: 1,
      paymentStatus: "COMPLETED", paymentRef: "receipt_1", paymentMethod: "PAYHERO",
      confirmedAt: new Date(), checkoutRequestId: "checkout_duplicate",
    };
    prisma.vote.findMany.mockResolvedValue([completedVote]);
    const optionUpdate = vi.fn();
    prisma.$transaction.mockImplementationOnce((fn) => fn({
      $queryRaw: vi.fn(),
      vote: { findUnique: vi.fn().mockResolvedValue(completedVote), update: vi.fn() },
      voteAuditLog: { findFirst: vi.fn().mockResolvedValue({ id: "success_audit" }), create: vi.fn() },
      voteOption: { update: optionUpdate },
      voteTransaction: { upsert: vi.fn() },
    }));

    const result = await handleVotePaymentSuccess({
      checkoutRequestId: "checkout_duplicate",
      mpesaReceipt: "receipt_1",
      callbackAmount: 10,
      callbackPhone: "254712345678",
    });

    expect(result).toMatchObject({ success: true, alreadyProcessed: true, voteCountAdded: 0 });
    expect(optionUpdate).not.toHaveBeenCalled();
  });

  it("reconciles a completed paid vote whose count marker is missing exactly once", async () => {
    const completedVote = {
      id: "vote_3", userId: "user_3", optionId: "option_3", pollId: "poll_3",
      phoneNumber: "254712345678", totalPrice: 1000, voteCount: 1,
      paymentStatus: "COMPLETED", paymentRef: "receipt_3", paymentMethod: "PAYHERO",
      confirmedAt: new Date(), checkoutRequestId: "checkout_3",
    };
    prisma.vote.findMany.mockResolvedValueOnce([completedVote]).mockResolvedValueOnce([]);
    const optionUpdate = vi.fn().mockResolvedValue({});
    const auditCreate = vi.fn().mockResolvedValue({});
    prisma.$transaction.mockImplementationOnce((fn) => fn({
      $queryRaw: vi.fn(),
      vote: {
        findUnique: vi.fn().mockResolvedValue(completedVote),
        update: vi.fn().mockResolvedValue({}),
      },
      voteAuditLog: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: auditCreate,
      },
      voteOption: { update: optionUpdate },
      voteTransaction: { upsert: vi.fn().mockResolvedValue({ id: "txn_3" }) },
    }));

    const result = await finalizeCompletedVotes();

    expect(result).toMatchObject([{ voteId: "vote_3", status: "success", voteCount: 1 }]);
    expect(optionUpdate).toHaveBeenCalledWith({
      where: { id: "option_3" },
      data: { voteCount: { increment: 1 }, totalRevenue: { increment: 1000 } },
    });
    expect(auditCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ action: "PAYMENT_FINALIZED", voteId: "vote_3" }),
    }));
  });
});
