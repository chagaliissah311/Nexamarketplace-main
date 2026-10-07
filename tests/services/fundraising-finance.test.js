// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
const db = vi.hoisted(() => ({ campaign: {}, payoutRequest: {}, payout: {}, recurringDonation: {}, fundraisingTransfer: {}, donation: {}, fundraisingDispute: {}, kycSubmission: {}, auditLog: {}, $queryRaw: vi.fn(), $transaction: vi.fn() }));
const provider = vi.hoisted(() => ({ submit: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ default: db }));
vi.mock("@/lib/fundraisingTransfers", () => ({ submitFundraisingB2c: provider.submit, validateFundraisingB2cConfig: vi.fn() }));
vi.mock("@/modules/fundraising/kyc-crypto.js", () => ({ decryptKycValue: () => "254712345678", encryptKycValue: (value) => `encrypted:${value}` }));
import { requestCreatorPayout, reviewCreatorPayout, executeCreatorPayout } from "../../modules/fundraising/finance.service.js";
import { completeTransfer, availableCampaignCents } from "../../modules/fundraising/finance.repository.js";
import { updateDonationStatusIfCurrent } from "../../modules/fundraising/donation.repository.js";
import { changeFundraisingCampaignStatus, openFundraisingDispute, reviewFundraisingDispute } from "../../modules/fundraising/dispute.service.js";
import { settleFundraisingTransfer } from "../../modules/fundraising/transfer-callback.service.js";
const transferId = "290f8d25-bc49-4e1e-bb38-f707898ee252";
let request, transfer, payout, requests;
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("FUNDRAISING_REFUND_POLICY", "donation_only");
  vi.stubEnv("FUNDRAISING_REFUND_FEE_SOURCE", "platform");
  request = { id: "request", campaignId: "campaign", requesterId: "owner", requestedAmountCents: 8000n, status: "pending" };
  payout = { id: "payout", campaignId: "campaign", recipientId: "owner", amountCents: 8000n, status: "PENDING" };
  transfer = { id: transferId, kind: "payout", status: "pending", paymentProvider: "mpesa", payoutId: "payout", amountCents: 8000n, reservedCents: 8000n, recipientEncrypted: "encrypted", payout };
  requests = [];
  // Model serialized transactions, including rollback, for competing requests.
  let queue = Promise.resolve();
  db.$transaction.mockImplementation((fn) => {
    const run = queue.then(async () => { const snapshot = structuredClone({ request, transfer, payout, requests });
      try { return await fn(db); } catch (e) { ({ request, transfer, payout, requests } = snapshot); throw e; } });
    queue = run.catch(() => {}); return run;
  });
  db.campaign.findFirst = db.campaign.findUnique = vi.fn(async () => ({ id: "campaign", slug: "cause", ownerId: "owner", status: "active" }));
  db.kycSubmission.findFirst = vi.fn(async () => ({ status: "approved", phoneVerifiedAt: new Date(), phoneNumberEncrypted: "encrypted" }));
  db.donation.aggregate = vi.fn(async ({ where }) => ({ _sum: { beneficiaryAmountCents: where.dispute ? 0n : 10000n } }));
  db.payout.aggregate = vi.fn(async () => ({ _sum: { amountCents: 0n } }));
  db.payoutRequest.aggregate = vi.fn(async () => ({ _sum: { requestedAmountCents: requests.reduce((n, r) => n + r.requestedAmountCents, 0n) } }));
  db.fundraisingTransfer.aggregate = vi.fn(async () => ({ _sum: { reservedCents: 0n } }));
  db.payoutRequest.findUnique = vi.fn(async () => ({ ...request }));
  db.payoutRequest.create = vi.fn(async ({ data }) => { const row = { ...data, id: `request-${requests.length}` }; requests.push(row); return row; });
  db.payoutRequest.update = vi.fn(async ({ data }) => Object.assign(request, data));
  db.payout.create = vi.fn(async () => payout);
  db.payout.update = vi.fn(async ({ data }) => Object.assign(payout, data));
  db.fundraisingTransfer.create = vi.fn(async ({ data }) => ({ ...data, status: "pending" }));
  db.fundraisingTransfer.findUnique = vi.fn(async () => ({ ...transfer, payout }));
  db.fundraisingTransfer.updateMany = vi.fn(async ({ where, data }) => { if (transfer.status !== where.status) return { count: 0 }; Object.assign(transfer, data); return { count: 1 }; });
  db.fundraisingTransfer.update = vi.fn(async ({ data }) => Object.assign(transfer, data));
  db.auditLog.create = vi.fn(async ({ data }) => data);
  provider.submit.mockResolvedValue({ ConversationID: "conversation" });
});
describe("fundraising payout safety", () => {
  it("accepts an approved phone with an attributed manual verification", async () => {
    db.kycSubmission.findFirst.mockResolvedValue({ status: "approved", phoneNumberEncrypted: "encrypted", phoneManuallyVerifiedAt: new Date(), phoneManuallyVerifiedById: "reviewer" });
    await expect(requestCreatorPayout("owner", "cause", { requestedAmountCents: 1000 })).resolves.toMatchObject({ requestedAmountCents: 1000n });
  });
  it.each([
    { phoneManuallyVerifiedAt: new Date() },
    { phoneManuallyVerifiedById: "reviewer" },
    {},
  ])("rejects an incomplete phone verification: %j", async (verification) => {
    db.kycSubmission.findFirst.mockResolvedValue({ status: "approved", phoneNumberEncrypted: "encrypted", ...verification });
    await expect(requestCreatorPayout("owner", "cause", { requestedAmountCents: 1000 })).rejects.toThrow("FUNDRAISING_KYC_REQUIRED_FOR_PAYOUT");
    expect(db.payoutRequest.create).not.toHaveBeenCalled();
  });
  it("rejects over-withdrawal", async () => {
    await expect(requestCreatorPayout("owner", "cause", { requestedAmountCents: 10100 })).rejects.toThrow("PAYOUT_AMOUNT_EXCEEDS_AVAILABLE_BALANCE");
    expect(db.payoutRequest.create).not.toHaveBeenCalled();
  });
  it("reserves funds atomically across concurrent requests", async () => {
    const results = await Promise.allSettled([requestCreatorPayout("owner", "cause", { requestedAmountCents: 8000 }), requestCreatorPayout("owner", "cause", { requestedAmountCents: 8000 })]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(requests).toHaveLength(1);
  });
  it("blocks double approval and creates exactly one transfer", async () => {
    const input = { requestId: "request", decision: "approve", note: "Evidence checked" };
    const results = await Promise.allSettled([reviewCreatorPayout("finance", input), reviewCreatorPayout("finance", input)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(db.fundraisingTransfer.create).toHaveBeenCalledTimes(1);
  });
  it("requires approved KYC and forbids self approval", async () => {
    await expect(reviewCreatorPayout("owner", { requestId: "request", decision: "approve", note: "Own campaign" })).rejects.toThrow("PAYOUT_SELF_APPROVAL_FORBIDDEN");
    db.kycSubmission.findFirst.mockResolvedValue({ status: "pending" });
    await expect(requestCreatorPayout("owner", "cause", { requestedAmountCents: 1000 })).rejects.toThrow("FUNDRAISING_KYC_REQUIRED_FOR_PAYOUT");
  });
  it("does not resend after a timeout or double click", async () => {
    provider.submit.mockRejectedValue(new Error("timeout"));
    await executeCreatorPayout("finance", transferId);
    await executeCreatorPayout("finance", transferId);
    expect(provider.submit).toHaveBeenCalledTimes(1);
    expect(transfer.status).toBe("processing");
    expect(transfer.failureCode).toBe("PROVIDER_OUTCOME_UNKNOWN");
  });
  it("holds open disputes and pending refunds out of available funds", async () => {
    db.donation.aggregate.mockImplementation(async ({ where }) => ({ _sum: { beneficiaryAmountCents: where.dispute ? 2000n : 10000n } }));
    db.fundraisingTransfer.aggregate.mockResolvedValue({ _sum: { reservedCents: 3000n } });
    expect(await availableCampaignCents(db, "campaign")).toBe(5000n);
  });
  it("settles duplicate callbacks only once", async () => {
    transfer.status = "processing";
    await completeTransfer(transferId, { success: true, receipt: "MPESA123" });
    await expect(completeTransfer(transferId, { success: true, receipt: "MPESA123" })).resolves.toMatchObject({ duplicate: true });
    expect(db.payout.update).toHaveBeenCalledTimes(1);
  });
  it("verifies the recipient and settles a completed donor refund", async () => {
    transfer.status = "processing";
    transfer.kind = "refund";
    transfer.donationId = "donation";
    transfer.payout = null;
    transfer.donation = { id: "donation", campaignId: "campaign", amountCents: 8000n, beneficiaryAmountCents: 7000n };
    db.fundraisingTransfer.findUnique = vi.fn(async () => ({ ...transfer, payout: null, donation: transfer.donation }));
    db.donation.findUnique = vi.fn().mockResolvedValue({ id: "donation", status: "confirmed" });
    db.donation.update = vi.fn();
    db.fundraisingDispute.findUnique = vi.fn().mockResolvedValue({ id: "dispute", status: "refund_pending" });
    db.fundraisingDispute.updateMany = vi.fn().mockResolvedValue({ count: 1 });
    const body = { Result: { ResultCode: 0, OriginatorConversationID: transferId, ConversationID: "conversation", TransactionID: "refund-receipt", ResultParameters: { ResultParameter: [
      { Key: "TransactionAmount", Value: 80 }, { Key: "ReceiverPartyPublicName", Value: "254712345678 - Donor" }, { Key: "TransactionReceipt", Value: "refund-receipt" },
    ] } } };
    await settleFundraisingTransfer(transferId, body);
    expect(db.donation.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "refunded" }) }));
    expect(db.fundraisingDispute.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ status: "refund_pending" }), data: expect.objectContaining({ status: "refunded" }) }));
  });
  it("rejects wrong amounts and recipients", async () => {
    const body = { Result: { ResultCode: 0, OriginatorConversationID: transferId, ConversationID: "conversation", TransactionID: "receipt", ResultParameters: { ResultParameter: [{ Key: "TransactionAmount", Value: 1 }, { Key: "ReceiverPartyPublicName", Value: "254700000000 - Name" }] } } };
    await expect(settleFundraisingTransfer(transferId, body)).rejects.toThrow("TRANSFER_AMOUNT_MISMATCH");
    body.Result.ResultParameters.ResultParameter[0].Value = 80;
    await expect(settleFundraisingTransfer(transferId, body)).rejects.toThrow("TRANSFER_RECIPIENT_MISMATCH");
    expect(db.payout.update).not.toHaveBeenCalled();
  });
  it("creates a reserved M-Pesa refund transfer for an approved dispute", async () => {
    const donation = { id: "donation", campaignId: "campaign", status: "confirmed", paymentProvider: "mpesa", amountCents: 5000n, chargeAmountCents: 5250n, beneficiaryAmountCents: 4800n };
    const dispute = { id: "dispute", donationId: donation.id, status: "open", donation };
    db.fundraisingDispute.findUnique = vi.fn().mockResolvedValue(dispute);
    db.fundraisingTransfer.create = vi.fn(async ({ data }) => ({ ...data, status: "pending" }));
    db.fundraisingDispute.updateMany = vi.fn().mockResolvedValue({ count: 1 });
    const result = await reviewFundraisingDispute("finance", { disputeId: dispute.id, decision: "refund", note: "Payment verified with donor", recipientPhone: "0712345678" });
    expect(result).toMatchObject({ status: "refund_pending" });
    expect(db.fundraisingTransfer.create).toHaveBeenCalledWith({ data: expect.objectContaining({ kind: "refund", amountCents: 5000n, reservedCents: 4800n, recipientEncrypted: "encrypted:254712345678" }) });
    expect(db.fundraisingDispute.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "refund_pending" }) }));
  });

  it("lets a finance admin open a dispute for a confirmed donor's gift", async () => {
    db.donation.findFirst = vi.fn().mockResolvedValue({ id: "donation", campaignId: "campaign" });
    db.donation.findUnique = vi.fn().mockResolvedValue({ id: "donation", status: "confirmed" });
    db.fundraisingDispute.findUnique = vi.fn().mockResolvedValue(null);
    db.fundraisingDispute.create = vi.fn(async ({ data }) => data);
    const result = await openFundraisingDispute("finance", { donationId: "donation", reason: "Donor contacted support for a refund" }, true);
    expect(db.donation.findFirst).toHaveBeenCalledWith({ where: { id: "donation" } });
    expect(result).toMatchObject({ donationId: "donation", openedById: "finance" });
    expect(result.id).toMatch(/^[0-9a-f-]{36}$/i);
    expect(db.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: "DISPUTE_OPENED" }) }));
  });
  it("queues confirmed donations and reopens old disputes when a campaign is cancelled", async () => {
    const campaign = { id: "campaign", slug: "cause", ownerId: "owner", status: "active" };
    db.campaign.findFirst = vi.fn().mockResolvedValue(campaign);
    db.campaign.findUnique = vi.fn().mockResolvedValue(campaign);
    db.campaign.update = vi.fn();
    db.recurringDonation.updateMany = vi.fn();
    db.fundraisingTransfer.findMany = vi.fn().mockResolvedValue([]);
    db.payoutRequest.updateMany = vi.fn();
    db.donation.findMany = vi.fn().mockResolvedValue([{ id: "new-donation" }, { id: "old-donation" }]);
    db.fundraisingDispute.findMany = vi.fn().mockResolvedValue([{ id: "old-dispute", donationId: "old-donation", status: "rejected" }]);
    db.fundraisingDispute.createMany = vi.fn();
    db.fundraisingDispute.updateMany = vi.fn().mockResolvedValue({ count: 1 });
    db.auditLog.createMany = vi.fn();
    const result = await changeFundraisingCampaignStatus("owner", "cause", { status: "cancelled", reason: "Beneficiary withdrew consent" });
    expect(result).toMatchObject({ status: "cancelled", confirmedDonationsQueuedForRefund: 2 });
    expect(db.fundraisingDispute.createMany).toHaveBeenCalledWith({ data: [expect.objectContaining({ donationId: "new-donation", openedById: "owner", reason: expect.stringContaining("Campaign cancelled") })] });
    expect(db.fundraisingDispute.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ id: { in: ["old-dispute"] } }), data: expect.objectContaining({ status: "open" }) }));
    expect(db.auditLog.createMany).toHaveBeenCalledWith({ data: expect.arrayContaining([expect.objectContaining({ action: "DISPUTE_OPENED_FOR_CAMPAIGN_CANCELLATION" }), expect.objectContaining({ action: "DISPUTE_REOPENED_FOR_CAMPAIGN_CANCELLATION" })]) });
  });

  it("opens a refund review when a confirmed payment lands after campaign cancellation", async () => {
    db.$queryRaw = vi.fn().mockResolvedValue([]);
    db.campaign.findUnique = vi.fn().mockResolvedValue({ id: "campaign", status: "cancelled" });
    db.donation.findUnique = vi.fn()
      .mockResolvedValueOnce({ id: "donation-1", campaignId: "campaign", status: "pending" })
      .mockResolvedValueOnce({ id: "donation-1", campaignId: "campaign", status: "confirmed" });
    db.donation.updateMany = vi.fn().mockResolvedValue({ count: 1 });
    db.fundraisingDispute.upsert = vi.fn().mockResolvedValue({ id: "dispute-1", donationId: "donation-1" });
    db.auditLog.create = vi.fn();

    const result = await updateDonationStatusIfCurrent("donation-1", "pending", "confirmed", "receipt-1");

    expect(db.fundraisingDispute.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { donationId: "donation-1" },
      create: expect.objectContaining({ donationId: "donation-1", reason: "Payment confirmed after campaign cancellation" }),
    }));
    expect(db.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ action: "LATE_PAYMENT_REFUND_REVIEW" }),
    }));
    expect(result).toMatchObject({ id: "donation-1", status: "confirmed" });
  });
it("records a manual provider refund and closes the dispute", async () => {
    const donation = { id: "donation", campaignId: "campaign", status: "confirmed", paymentProvider: "retired_gateway", amountCents: 5000n, chargeAmountCents: 5000n, beneficiaryAmountCents: 4800n };
    const dispute = { id: "dispute", donationId: donation.id, status: "open", donation };
    db.fundraisingDispute.findUnique = vi.fn().mockResolvedValue(dispute);
    db.fundraisingTransfer.findUnique = vi.fn().mockResolvedValue(null);
    db.donation.update = vi.fn();
    db.fundraisingDispute.updateMany = vi.fn().mockResolvedValue({ count: 1 });
    const result = await reviewFundraisingDispute("finance", { disputeId: dispute.id, decision: "refund_manual", note: "External provider refund confirmed", providerReference: "MANUAL-REF-123" });
    expect(result).toEqual({ id: dispute.id, status: "refunded" });
    expect(db.donation.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "refunded" }) }));
    expect(db.fundraisingDispute.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "refunded", resolutionNote: expect.stringContaining("MANUAL-REF-123") }) }));
  });
});
