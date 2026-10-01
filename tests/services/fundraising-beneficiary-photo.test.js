// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
const lookup = vi.hoisted(() => vi.fn());
vi.mock("@/configs/imageKit", () => ({ default: { getFileDetails: lookup } }));
import { verifyBeneficiaryPhoto } from "@/lib/fundraisingBeneficiaryPhoto";
describe("public beneficiary photos", () => {
  beforeEach(() => lookup.mockResolvedValue({ filePath: "/fundraising/beneficiaries/owner/photo.jpg", fileType: "image", size: 50000, isPrivateFile: false, url: "https://ik.imagekit.io/account/fundraising/beneficiaries/owner/photo.jpg" }));
  it("accepts a public photo owned by the creator", async () => {
    await expect(verifyBeneficiaryPhoto("owner", "file-id")).resolves.toContain("/owner/photo.jpg");
    expect(lookup).toHaveBeenCalledWith("file-id");
  });
  it("rejects another user's photo", async () => {
    await expect(verifyBeneficiaryPhoto("intruder", "file-id")).rejects.toThrow("INVALID_BENEFICIARY_PHOTO");
  });
  it.each([
    { filePath: "/fundraising/beneficiaries/owner/photo.svg" }, { isPrivateFile: true },
    { fileType: "non-image" }, { size: 6 * 1024 * 1024 }, { url: "http://ik.imagekit.io/photo.jpg" },
  ])("rejects unsafe photo metadata %j", async (overrides) => {
    const baseline = await lookup(); lookup.mockResolvedValue({ ...baseline, ...overrides });
    await expect(verifyBeneficiaryPhoto("owner", "file-id")).rejects.toThrow();
  });
});
