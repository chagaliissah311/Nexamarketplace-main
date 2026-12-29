const FALLBACK_BRAND = Object.freeze({ name: "NexaAfriqa Events", logo: null, poweredBy: "NexaAfriqa" });

/** Event-specific organizer identity takes precedence over the marketplace store name. */
export function resolveEventBranding(event) {
  const store = event?.store;
  const name = (event?.organizerName || store?.name)?.trim();
  return {
    name: name || FALLBACK_BRAND.name,
    logo: typeof store?.logo === "string" && store.logo.trim() ? store.logo.trim() : null,
    poweredBy: FALLBACK_BRAND.poweredBy,
  };
}

function trustedLogoUrl(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    const host = url.hostname.toLowerCase();
    if (url.protocol !== "https:" || url.username || url.password) return null;
    if (host !== "ik.imagekit.io" && !host.endsWith(".imagekit.io")) return null;
    return url;
  } catch { return null; }
}

/** Fetch only ImageKit public media, with strict time, size and type bounds. */
export async function fetchEventBrandLogo(value) {
  const url = trustedLogoUrl(value);
  if (!url) return null;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(2500), redirect: "error" });
    if (!response.ok) return null;
    const type = response.headers.get("content-type")?.split(";")[0].toLowerCase();
    if (type !== "image/png" && type !== "image/jpeg") return null;
    const declaredSize = Number(response.headers.get("content-length"));
    if (Number.isFinite(declaredSize) && declaredSize > 1_500_000) return null;
    const bytes = await readBoundedBody(response, 1_500_000);
    if (!bytes) return null;
    return { bytes, type };
  } catch { return null; }
}

export async function readBoundedBody(response, maxBytes) {
  if (!response.body?.getReader) return null;
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return size ? bytes : null;
}

export function safeEventBrandLogoUrl(value) {
  return trustedLogoUrl(value)?.toString() || null;
}
