import { MAX_AUDITION_VIDEO_BYTES, MAX_AUDITION_VIDEO_SECONDS } from "./auditionVideoPolicy.js";

const retryableStatuses = new Set([408, 500, 502, 503, 504]);

export async function uploadAuditionVideo(file, duration, onRetry = () => {}) {
  if (!(file instanceof File) || file.size > MAX_AUDITION_VIDEO_BYTES) {
    throw new Error("The performance video must be 50 MB or smaller.");
  }
  if (!Number.isFinite(duration) || duration <= 0 || duration > MAX_AUDITION_VIDEO_SECONDS) {
    throw new Error("The video must finish validation before uploading. Choose a video up to 60 seconds long.");
  }
  for (let attempt = 0; attempt < 3; attempt += 1) {
    let failure;
    let retryable = false;
    try {
      const response = await fetch("/api/auditions/video/upload-url", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fileName: file.name, contentType: file.type, size: file.size, duration }) });
      const payload = await response.json().catch(() => ({}));
      if (response.ok && typeof payload.uploadUrl === "string" && typeof payload.fileId === "string") {
        const upload = await fetch(payload.uploadUrl, { method: "PUT", headers: { "Content-Type": payload.contentType || file.type }, body: file });
        if (upload.ok) return payload.fileId;
        failure = new Error("Unable to store your performance video. Please try again.");
        retryable = retryableStatuses.has(upload.status);
      } else {
        failure = new Error(payload.error || "Unable to upload your video. Please try again.");
        retryable = retryableStatuses.has(response.status);
      }
    } catch (error) {
      failure = new Error("The video upload connection was interrupted. Please try again.");
      retryable = error instanceof TypeError;
    }
    if (!retryable || attempt === 2) throw failure;
    onRetry(attempt + 1);
    await new Promise((resolve) => setTimeout(resolve, 750 * (attempt + 1)));
  }
}
