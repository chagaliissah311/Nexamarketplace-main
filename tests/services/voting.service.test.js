import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  default: {
    vote: { findMany: vi.fn() },
    voteAuditLog: { create: vi.fn() },
  },
}));

import { calculateVoteTotal, handleVotePaymentSuccess } from "@/services/voting.service";
const prisma = (await import("@/lib/prisma")).default;

describe("voting service payment safeguards", () => {
  beforeEach(() => vi.clearAllMocks());

  it("rejects invalid vote quantities instead of silently changing them", async () => {
    await expect(calculateVoteTotal("not-a-number")).rejects.toThrow("positive whole number");
    await expect(calculateVoteTotal(1.5)).rejects.toThrow("positive whole number");
    await expect(calculateVoteTotal(1001)).rejects.toThrow("Maximum 1000");
    await expect(calculateVoteTotal(2)).resolves.toBe(2000);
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
});
