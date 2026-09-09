import { describe, expect, it, vi } from "vitest";
import { validateStoreIdentityPhotos } from "../lib/storeIdentityPhotos";

const photos = Object.fromEntries(["face", "front", "back"].map(kind => [kind, {
  fileId: kind, filePath: `/verification-documents/user_1/${kind}.jpg`,
}]));
const details = id => ({ filePath: photos[id].filePath, isPrivateFile: true, fileType: "image", name: `${id}.jpg`, size: 100 });

describe("store identity photo submission", () => {
  it("accepts three distinct private photos belonging to the applicant folder", async () => {
    await expect(validateStoreIdentityPhotos(photos, "user_1", details)).resolves.toEqual(photos);
  });
  it("rejects missing photos and another user's folder before accessing storage", async () => {
    const get = vi.fn();
    await expect(validateStoreIdentityPhotos({}, "user_1", get)).rejects.toThrow();
    await expect(validateStoreIdentityPhotos(photos, "user_2", get)).rejects.toThrow();
    expect(get).not.toHaveBeenCalled();
  });
  it.each([
    { isPrivateFile: false }, { size: 6 * 1024 * 1024 }, { size: 0 },
    { filePath: "/different.jpg" }, { fileType: "non-image" }, { name: "document.svg" },
  ])("rejects invalid storage details %j", async override => {
    await expect(validateStoreIdentityPhotos(photos, "user_1", id => ({ ...details(id), ...override }))).rejects.toThrow();
  });
  it("rejects reusing the same image for multiple required photos", async () => {
    await expect(validateStoreIdentityPhotos({ ...photos, back: photos.front }, "user_1", details)).rejects.toThrow("separate");
  });
});
