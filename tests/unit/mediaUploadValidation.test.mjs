import { describe, expect, it } from "vitest";
import { validateUploadFile } from "../../lib/mediaUploadValidation.js";

describe("validateUploadFile", () => {
  it("rejects files with an unsupported MIME type", () => {
    const file = new File(["hello"], "notes.txt", { type: "text/plain" });

    const result = validateUploadFile(file, {
      allowedTypes: ["image/png"],
      maxSizeBytes: 5 * 1024 * 1024,
      fieldName: "image",
    });

    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/image\/png/i);
  });

  it("rejects files that exceed the size limit", () => {
    const file = new File(["x".repeat(6 * 1024 * 1024)], "large.png", { type: "image/png" });

    const result = validateUploadFile(file, {
      allowedTypes: ["image/png"],
      maxSizeBytes: 5 * 1024 * 1024,
      fieldName: "image",
    });

    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/exceeds/i);
  });

  it("accepts files that fit the configured limits", () => {
    const file = new File(["ok"], "photo.png", { type: "image/png" });

    const result = validateUploadFile(file, {
      allowedTypes: ["image/png"],
      maxSizeBytes: 5 * 1024 * 1024,
      fieldName: "image",
    });

    expect(result.ok).toBe(true);
    expect(result.error).toBeUndefined();
  });
});
