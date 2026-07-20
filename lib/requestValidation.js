export function validateJsonRequest(request, { maxBodyBytes = 64 * 1024 } = {}) {
  const contentType = request.headers.get("content-type") || "";
  const contentLength = request.headers.get("content-length");

  if (!contentType.toLowerCase().includes("application/json")) {
    return {
      ok: false,
      status: 415,
      error: "Content-Type must be application/json",
    };
  }

  if (contentLength && Number(contentLength) > maxBodyBytes) {
    return {
      ok: false,
      status: 413,
      error: "Request body too large",
    };
  }

  return { ok: true };
}

export function validateWebhookHeaders(headers, { maxAgeSeconds = 300 } = {}) {
  const svixId = headers.get("svix-id") || "";
  const svixTimestamp = headers.get("svix-timestamp") || "";
  const svixSignature = headers.get("svix-signature") || "";

  if (!svixId || !svixTimestamp || !svixSignature) {
    return {
      ok: false,
      status: 400,
      error: "Missing svix headers",
    };
  }

  const timestamp = Number(svixTimestamp);
  if (!Number.isFinite(timestamp)) {
    return {
      ok: false,
      status: 400,
      error: "Invalid svix timestamp",
    };
  }

  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - timestamp) > maxAgeSeconds) {
    return {
      ok: false,
      status: 400,
      error: "Stale svix timestamp",
    };
  }

  return { ok: true };
}
