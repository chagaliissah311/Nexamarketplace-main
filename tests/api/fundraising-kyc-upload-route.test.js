// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ auth: vi.fn(), limit: vi.fn(), upload: vi.fn(), sign: vi.fn() }));
vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth }));
vi.mock("@/lib/redisRateLimiter", () => ({ checkRateLimit: mocks.limit }));
vi.mock("@/lib/kycStorage", () => ({ uploadPrivateKycDocument: mocks.upload, createKycUploadUrl: mocks.sign }));
import { POST } from "../../app/api/fundraising/kyc/upload/route.js";
beforeEach(() => { vi.resetAllMocks(); mocks.auth.mockResolvedValue({ userId: "owner" }); mocks.limit.mockResolvedValue({ allowed: true }); });
describe("KYC upload route", () => {
  it("relays multipart documents server-side instead of returning a browser R2 URL", async () => {
    const body = new FormData(); body.append("kind", "selfie"); body.append("file", new File(["image"], "photo.jpg", { type: "image/jpeg" }));
    mocks.upload.mockResolvedValue({ storageKey: "fundraising-kyc/owner/selfie/photo.jpg" });
    const response = await POST(new Request("https://example.test/api/fundraising/kyc/upload", { method: "POST", body }));
    expect(response.status).toBe(200);
    expect(mocks.upload).toHaveBeenCalledWith("owner", "selfie", expect.objectContaining({ name: "photo.jpg" }));
    expect(mocks.sign).not.toHaveBeenCalled();
    expect(await response.json()).not.toHaveProperty("uploadUrl");
  });
  it("requires authentication before reading or storing documents", async () => {
    mocks.auth.mockResolvedValue({ userId: null });
    expect((await POST(new Request("https://example.test/api", { method: "POST" }))).status).toBe(401);
    expect(mocks.upload).not.toHaveBeenCalled();
  });
  it("rejects excessive body bytes even without Content-Length", async () => {
    const body = new FormData(); body.append("kind", "selfie"); body.append("file", new Blob([new Uint8Array(5 * 1024 * 1024)], { type: "image/jpeg" }), "photo.jpg");
    // Model received HTTP bytes. Cancelling Node's lazily generated multipart
    // request stream itself hits an Undici producer race unrelated to this API.
    const encoded = new Response(body);
    const bytes = await encoded.arrayBuffer();
    expect((await POST(new Request("https://example.test/api", { method: "POST", headers: { "Content-Type": encoded.headers.get("content-type") }, body: bytes }))).status).toBe(413);
    expect(mocks.upload).not.toHaveBeenCalled();
  });
});
