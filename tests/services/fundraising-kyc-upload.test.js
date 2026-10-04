// @vitest-environment node
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
const send = vi.hoisted(() => vi.fn());
vi.mock("@/lib/r2.js", () => ({ r2: { send } }));
import { uploadPrivateKycDocument } from "@/lib/kycStorage";
beforeEach(() => { vi.resetAllMocks(); vi.stubEnv("KYC_R2_BUCKET_NAME", "private-kyc-test"); send.mockResolvedValue({}); });
afterEach(() => vi.unstubAllEnvs());
describe("same-origin private KYC uploads", () => {
  it("uploads into the private bucket with owner metadata and returns no public URL", async () => {
    const file = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], "selfie.jpg", { type: "image/jpeg" });
    const result = await uploadPrivateKycDocument("owner", "selfie", file);
    expect(result.storageKey).toMatch(/^fundraising-kyc\/owner\/selfie\/.+\.jpg$/);
    expect(result).not.toHaveProperty("url");
    expect(send.mock.calls[0][0].input).toMatchObject({ Bucket: "private-kyc-test", Metadata: { owner: "owner", documentkind: "selfie" }, CacheControl: "private, no-store" });
    expect(send.mock.calls[0][0].input).not.toHaveProperty("ACL");
  });
  it("rejects forged image MIME types before storage", async () => {
    await expect(uploadPrivateKycDocument("owner", "selfie", new File(["<html>"], "photo.jpg", { type: "image/jpeg" }))).rejects.toThrow("INVALID_KYC_FILE_CONTENT");
    expect(send).not.toHaveBeenCalled();
  });
  it("rejects PDFs for selfies and oversized relay bodies", async () => {
    await expect(uploadPrivateKycDocument("owner", "selfie", new File(["%PDF-1.7"], "selfie.pdf", { type: "application/pdf" }))).rejects.toThrow("INVALID_KYC_FILE_TYPE");
    await expect(uploadPrivateKycDocument("owner", "id_document", { type: "image/jpeg", size: 5 * 1024 * 1024, arrayBuffer: vi.fn() })).rejects.toThrow("INVALID_KYC_FILE_SIZE");
    expect(send).not.toHaveBeenCalled();
  });
});
