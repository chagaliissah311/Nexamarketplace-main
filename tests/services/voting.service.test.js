import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  default: {
    vote: {
      findMany: vi.fn(),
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

import { calculateVoteTotal, finalizeCompletedVotes, getNomineeForShare, handleVotePaymentSuccess } from "@/services/voting.service";
const prisma = (await import("@/lib/prisma")).default;

describe("voting service payment safeguards", () => {
  beforeEach(() => vi.clearAllMocks());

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
