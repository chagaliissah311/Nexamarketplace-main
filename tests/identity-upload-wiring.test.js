import { afterEach, describe, expect, it, vi } from "vitest";
import { uploadToImageKit } from "../lib/imageKitClientUpload";

afterEach(() => vi.unstubAllGlobals());

describe("identity multi-file upload", () => {
  it("uses a different authorization token for each photo and logo", async () => {
    let tokens = 0;
    const received = [];
    vi.stubGlobal("fetch", vi.fn(async (url, options) => {
      if (url === "/api/store/upload-auth") return { ok: true, json: async () => ({
        token: `token-${++tokens}`, signature: "signature", expire: 9999999999,
        publicKey: "public", uploadEndpoint: "https://upload.imagekit.io/api/v1/files/upload",
      }) };
      received.push({ token: options.body.get("token"), private: options.body.get("isPrivateFile") });
      return { ok: true, json: async () => ({ url: "https://example.test/image.jpg", fileId: "id", filePath: "/image.jpg" }) };
    }));
    for (let index = 0; index < 4; index++) {
      await uploadToImageKit(new File(["photo"], "photo.jpg", { type: "image/jpeg" }), "/verification-documents/user", { privateFile: index < 3 });
    }
    expect(new Set(received.map(item => item.token)).size).toBe(4);
    expect(received.map(item => item.private)).toEqual(["true", "true", "true", "false"]);
  });
});
