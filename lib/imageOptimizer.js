const endpoint = process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT || process.env.IMAGEKIT_URL_ENDPOINT;

export function optimizeImageUrl(src, { width = 1200, quality = "auto", format = "webp" } = {}) {
  if (typeof src !== "string" || !src || src.startsWith("data:")) return src;
  if (!src || src.startsWith("http")) return src;
  if (!endpoint) return src;

  try {
    const url = new URL(src, endpoint);
    const isImageKitUrl = url.hostname.includes("imagekit.io") || url.hostname.includes("ik.imagekit.io");
    if (isImageKitUrl) {
      const hasExistingTransform = url.searchParams.has("tr");
      if (!hasExistingTransform) {
        url.searchParams.set("tr", `w-${width},q-${quality},f-${format}`);
      }
      return url.toString();
    }

    return src;
  } catch {
    return src;
  }
}
