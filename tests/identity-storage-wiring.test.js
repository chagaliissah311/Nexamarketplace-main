import { beforeEach, describe, expect, it, vi } from "vitest";
const tx = vi.hoisted(() => ({
  user: { upsert: vi.fn() }, store: { create: vi.fn() }, vendorBalance: { upsert: vi.fn() },
  verificationProfile: { findUnique: vi.fn(), upsert: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ default: { $transaction: fn => fn(tx), verificationProfile: tx.verificationProfile } }));
import { createStoreApplication } from "../modules/stores/stores.repository.js";
import { upsertVerification } from "../modules/verification/verification.repository.js";
import { getVerificationDocumentPath } from "../modules/verification";
const photos = { face: { filePath: "/verification-documents/user/face.jpg" }, front: { filePath: "/verification-documents/user/front.jpg" }, back: { filePath: "/verification-documents/user/back.jpg" } };
beforeEach(() => { vi.clearAllMocks(); tx.verificationProfile.findUnique.mockResolvedValue(null); });
describe("store identity persistence and review", () => {
  it("saves photo references with the store inside its transaction", async () => {
    tx.store.create.mockResolvedValue({ id: "store" });
    await createStoreApplication("user", { storeType: "GENERAL", identityPhotos: photos });
    expect(tx.verificationProfile.upsert.mock.calls[0][0].create).toMatchObject({ userId: "user", profileType: "VENDOR", metadata: { storeIdentityPhotos: photos } });
  });
  it("preserves photos when the applicant resubmits a profile document", async () => {
    tx.verificationProfile.findUnique.mockResolvedValue({ metadata: { storeIdentityPhotos: photos } });
    await upsertVerification("user", "VENDOR", { documentFilePath: "/new.pdf" });
    expect(tx.verificationProfile.upsert.mock.calls[0][0].update.metadata).toEqual({ documentFilePath: "/new.pdf", storeIdentityPhotos: photos });
  });
  it("resolves each admin photo link and rejects unsupported kinds", async () => {
    tx.verificationProfile.findUnique.mockResolvedValue({ metadata: { storeIdentityPhotos: photos } });
    for (const kind of ["face", "front", "back"]) expect(await getVerificationDocumentPath("id", kind)).toBe(photos[kind].filePath);
    expect(await getVerificationDocumentPath("id", "unknown")).toBe("");
  });
});
