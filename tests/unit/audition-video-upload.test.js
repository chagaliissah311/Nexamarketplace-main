import { afterEach, expect, it, vi } from "vitest";
import { uploadAuditionVideo } from "@/lib/auditionVideoUpload";

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
const video = () => new File(["video"], "performance.mp4", { type: "video/mp4" });
const response = (status, payload) => ({ ok: status >= 200 && status < 300, status, json: async () => payload });

it.each([503, 504, "network"])("recovers from a temporary %s upload failure", async (failure) => {
  vi.useFakeTimers();
  const fetch = vi.fn();
  if (failure === "network") fetch.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  else fetch.mockResolvedValueOnce(response(failure, {}));
  fetch.mockResolvedValueOnce(response(200, { uploadUrl: "https://r2.example/upload", fileId: "r2:auditions/videos/test.mp4", contentType: "video/mp4" }));
  fetch.mockResolvedValueOnce(response(200, {}));
  vi.stubGlobal("fetch", fetch);
  const retry = vi.fn();
  const pending = uploadAuditionVideo(video(), 20, retry);
  await vi.runAllTimersAsync();
  expect(await pending).toBe("r2:auditions/videos/test.mp4");
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(retry).toHaveBeenCalledTimes(1);
});

it.each([400, 401, 413, 429])("does not retry permanent HTTP %s failures", async (status) => {
  const fetch = vi.fn().mockResolvedValue(response(status, { error: "Upload rejected" }));
  vi.stubGlobal("fetch", fetch);
  await expect(uploadAuditionVideo(video(), 20)).rejects.toThrow("Upload rejected");
  expect(fetch).toHaveBeenCalledTimes(1);
});

it("stops after three temporary failures", async () => {
  vi.useFakeTimers();
  const fetch = vi.fn().mockResolvedValue(response(503, {}));
  vi.stubGlobal("fetch", fetch);
  const pending = expect(uploadAuditionVideo(video(), 20)).rejects.toThrow("Unable to upload");
  await vi.runAllTimersAsync();
  await pending;
  expect(fetch).toHaveBeenCalledTimes(3);
});

it.each([null, NaN, 0, Infinity, 61])("does not upload an unvalidated duration %s", async (duration) => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  await expect(uploadAuditionVideo(video(), duration)).rejects.toThrow("finish validation");
  expect(fetch).not.toHaveBeenCalled();
});

it("rejects a successful response missing an uploaded file ID", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(200, {})));
  await expect(uploadAuditionVideo(video(), 20)).rejects.toThrow("Unable to upload");
});
