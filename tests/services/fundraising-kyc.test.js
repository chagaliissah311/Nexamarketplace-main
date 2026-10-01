import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  values: new Map(),
  sendSms: vi.fn(),
  verifyUpload: vi.fn(),
  latestKyc: vi.fn(),
  createSubmission: vi.fn(),
  findSubmission: vi.fn(),
  listQueue: vi.fn(),
  updateStatus: vi.fn(),
  findApprovedKyc: vi.fn(),
  findCampaign: vi.fn(),
  getAvailable: vi.fn(),
  createPayoutRequest: vi.fn(),
  createPayout: vi.fn(),
  appendAudit: vi.fn(),
}));

vi.mock("@/lib/redisClient", () => ({ default: {
  get: vi.fn(async (key) => mocks.values.get(key) ?? null),
  setex: vi.fn(async (key, _ttl, value) => { mocks.values.set(key, value); }),
  del: vi.fn(async (key) => mocks.values.delete(key)),
} }));
vi.mock("@/lib/kycSms", () => ({ sendKycPhoneVerificationCode: mocks.sendSms }));
vi.mock("@/lib/kycStorage", () => ({ verifyKycUpload: mocks.verifyUpload }));
vi.mock("@/modules/fundraising/kyc-crypto.js", () => ({ encryptKycValue: (value) => `encrypted:${value}` }));
vi.mock("@/modules/fundraising/fundraising.service.js", () => ({ appendFundraisingAuditLog: mocks.appendAudit }));
vi.mock("@/modules/fundraising/kyc.repository.js", () => ({
  findLatestFundraisingKyc: mocks.latestKyc,
  createFundraisingKycSubmission: mocks.createSubmission,
  findFundraisingKycSubmissionForAdmin: mocks.findSubmission,
  listFundraisingKycQueue: mocks.listQueue,
  updateFundraisingKycStatus: mocks.updateStatus,
  findApprovedKycForPayout: mocks.findApprovedKyc,
  findCampaignForPayout: mocks.findCampaign,
  getAvailableFundraisingPayoutCents: mocks.getAvailable,
  createFundraisingPayoutRequest: mocks.createPayoutRequest,
  createFundraisingPayoutIfKycApproved: mocks.createPayout,
}));
vi.mock("@/modules/fundraising/fundraising.repository.js", () => ({ findFundraisingCampaignBySlugForOwner: vi.fn() }));

import {
  assertCampaignOwnerKycApproved,
  reviewFundraisingKyc,
  sendFundraisingKycPhoneCode,
  submitCreatorFundraisingKyc,
  verifyFundraisingKycPhoneCode,
} from "@/modules/fundraising/kyc.service.js";

const files = {
  id_document: "fundraising-kyc/user-1/id_document/id.pdf",
  selfie: "fundraising-kyc/user-1/selfie/selfie.jpg",
  beneficiary_proof: "fundraising-kyc/user-1/beneficiary_proof/proof.pdf",
};

describe("fundraising creator KYC", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.values.clear();
    vi.stubEnv("KYC_OTP_SECRET", "test-only-phone-verification-secret");
    vi.stubEnv("FUNDRAISING_KYC_ENCRYPTION_KEY", "test-only-id-encryption-secret");
    mocks.sendSms.mockResolvedValue({ sent: true });
    mocks.verifyUpload.mockImplementation(async (_userId, storageKey) => ({ storageKey }));
    mocks.latestKyc.mockResolvedValue(null);
    mocks.createSubmission.mockResolvedValue({ id: "kyc-1", status: "pending", idNumberLastFour: "1234" });
    mocks.appendAudit.mockResolvedValue({ id: "audit-1" });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("verifies a phone using an expiring six-digit SMS challenge", async () => {
    await sendFundraisingKycPhoneCode("user-1", "0712345678");
    const code = mocks.sendSms.mock.calls[0][1];

    await expect(verifyFundraisingKycPhoneCode("user-1", "+254 712 345 678", code)).resolves.toMatchObject({ phoneLastFour: "5678" });
    expect(mocks.sendSms).toHaveBeenCalledWith("254712345678", expect.stringMatching(/^\d{6}$/));
  });

  it("returns the OTP only for the development stub or explicit on-screen mode", async () => {
    mocks.sendSms.mockResolvedValue({ sent: true, provider: "dev-stub", debugCode: "123456" });

    await expect(sendFundraisingKycPhoneCode("user-1", "0712345678")).resolves.toMatchObject({
      phoneLastFour: "5678",
      debugCode: "123456",
    });

    mocks.sendSms.mockResolvedValue({ sent: true, provider: "onscreen", debugCode: "654321" });
    await expect(sendFundraisingKycPhoneCode("user-2", "0712345678")).resolves.toMatchObject({ debugCode: "654321" });

    mocks.sendSms.mockResolvedValue({ sent: true, provider: "africas-talking" });
    await expect(sendFundraisingKycPhoneCode("user-3", "0712345678")).resolves.not.toHaveProperty("debugCode");
  });

  it("encrypts identity/phone data and accepts only owner-scoped private uploads", async () => {
    await sendFundraisingKycPhoneCode("user-1", "0712345678");
    const code = mocks.sendSms.mock.calls[0][1];
    await verifyFundraisingKycPhoneCode("user-1", "0712345678", code);

    await expect(submitCreatorFundraisingKyc("user-1", { idNumber: "12-345-1234", phone: "0712345678", files })).resolves.toMatchObject({ status: "pending" });
    expect(mocks.createSubmission).toHaveBeenCalledWith(expect.objectContaining({
      idNumberEncrypted: "encrypted:123451234",
      idNumberLastFour: "1234",
      phoneNumberEncrypted: "encrypted:254712345678",
      phoneVerifiedAt: expect.any(Date),
      documentStorageKeys: Object.values(files),
    }));
    expect(mocks.verifyUpload).toHaveBeenCalledTimes(3);
  });

  it("requires a verified phone before KYC submission", async () => {
    await expect(submitCreatorFundraisingKyc("user-1", { idNumber: "123451234", phone: "0712345678", files })).rejects.toThrow("KYC_PHONE_NOT_VERIFIED");
    expect(mocks.createSubmission).not.toHaveBeenCalled();
  });

  it("requires complete documents and verified phone before approval", async () => {
    mocks.findSubmission.mockResolvedValue({ id: "kyc-1", status: "pending", phoneVerifiedAt: null, idDocumentStorageKey: null, selfieStorageKey: null, beneficiaryProofStorageKey: null });
    await expect(reviewFundraisingKyc("admin-1", { submissionId: "kyc-1", status: "approved" })).rejects.toThrow("KYC_PHONE_NOT_VERIFIED");
    expect(mocks.updateStatus).not.toHaveBeenCalled();
  });

  it("blocks payout eligibility until an approved phone-verified KYC exists", async () => {
    mocks.findApprovedKyc.mockResolvedValue(null);
    await expect(assertCampaignOwnerKycApproved("creator-1")).rejects.toThrow("FUNDRAISING_KYC_REQUIRED_FOR_PAYOUT");
  });
});