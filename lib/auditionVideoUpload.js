const retryableStatuses = new Set([408, 500, 502, 503, 504]);

export async function uploadAuditionVideo(file, duration, onRetry = () => {}) {
  if (!Number.isFinite(duration) || duration <= 0 || duration > 30) {
    throw new Error("The video must finish validation before uploading. Choose a video up to 30 seconds long.");
  }
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const body = new FormData();
    body.append("video", file);
    body.append("duration", String(duration));
    let failure;
    let retryable = false;
    try {
      const response = await fetch("/api/auditions/video", { method: "POST", body });
      const payload = await response.json().catch(() => ({}));
      if (response.ok && typeof payload.fileId === "string" && payload.fileId.startsWith("r2:auditions/videos/")) return payload.fileId;
      failure = new Error(payload.error || (response.status === 413
        ? "This video exceeds the upload service limit. Try a smaller video."
        : "Unable to upload your video. Please try again."));
      retryable = retryableStatuses.has(response.status);
    } catch (error) {
      failure = new Error("The video upload connection was interrupted. Please try again.");
      retryable = error instanceof TypeError;
    }
    if (!retryable || attempt === 2) throw failure;
    onRetry(attempt + 1);
    await new Promise((resolve) => setTimeout(resolve, 750 * (attempt + 1)));
  }
}
