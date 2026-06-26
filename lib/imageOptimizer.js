const endpoint = process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT;

export function optimizeImageUrl(src, { width = 1200, quality = "auto", format = "webp" } = {}) {
  if (typeof src !== "string" || !src || src.startsWith("data:") || src.startsWith("http")) return src;
  if (!endpoint) return src;

  try {
    const url = new URL(src, endpoint);
    url.searchParams.set("tr", `w-${width},q-${quality},f-${format}`);
    return url.toString();
  } catch {
    return src;
  }
}
