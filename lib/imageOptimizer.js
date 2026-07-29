const endpoint = process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT || process.env.IMAGEKIT_URL_ENDPOINT;

const LOCAL_IMAGE_MAP = {
  '/products/images/dance_img1.jpeg': '/images/dance_img1.jpeg',
  '/products/images/dance_img2.jpeg': '/images/dance_img2.jpeg',
  '/products/images/dance_img3.jpeg': '/images/dance_img3.jpeg',
  '/products/images/vocal_img1.jpeg': '/images/vocal_img1.jpeg',
  '/products/images/vocal_img2.jpeg': '/images/vocal_img2.jpeg',
  '/products/images/vocal_img3.jpeg': '/images/vocal_img3.jpeg',
  '/products/images/theatre_img.jpeg': '/images/theatre_img.jpeg',
  '/products/images/service_img1.jpeg': '/images/service_img1.jpeg',
  '/products/images/service_img2.jpeg': '/images/service_img2.jpeg',
  '/products/images/service_img3.jpeg': '/images/service_img3.jpeg',
  '/products/images/service_img4.jpeg': '/images/service_img4.jpeg',
  '/products/images/service_img5.jpeg': '/images/service_img5.jpeg',
  '/products/images/service_img6.jpeg': '/images/service_img6.jpeg',
  '/products/images/service_img7.jpeg': '/images/service_img7.jpeg',
  '/products/images/service_img8.jpeg': '/images/service_img8.jpeg',
  '/products/images/service_img9.jpeg': '/images/service_img9.jpeg',
  '/products/images/service_img10.jpeg': '/images/service_img10.jpeg',
  '/products/images/service_img11.jpeg': '/images/service_img11.jpeg',
  '/products/images/service_img12.jpeg': '/images/service_img12.jpeg',
  '/products/images/Document_folder.jpg': '/images/Document_folder.jpg',
  '/products/images/contemporary_img.jpeg': '/images/contemporary_img.jpeg',
  '/products/images/comedy_img.jpeg': '/images/comedy_img.jpeg',
  '/products/images/cultural_creative_img.jpeg': '/images/cultural_creative_img.jpeg',
  '/products/images/choral_verse_img.jpeg': '/images/choral_verse_img.jpeg',
  '/products/images/solo_verse_img.jpeg': '/images/solo_verse_img.jpeg',
  '/products/images/monologue_img.jpeg': '/images/monologue_img.jpeg',
  '/products/images/play_img.jpeg': '/images/play_img.jpeg',
  '/products/images/stage_play_img.jpeg': '/images/stage_play_img.jpeg',
}

function getLocalFallback(imagekitUrl) {
  try {
    const url = new URL(imagekitUrl);
    const pathname = url.pathname;
    const mapped = LOCAL_IMAGE_MAP[pathname];
    if (mapped) return mapped;
    const filename = pathname.split('/').pop() || '';
    const stripped = filename.replace(/\.[^.]+$/, '');
    const candidates = [
      `/images/${filename}`,
      `/images/${stripped}.jpeg`,
      `/images/${stripped}.jpg`,
      `/images/${stripped}.png`,
      `/images/${stripped}.webp`,
    ];
    for (const candidate of candidates) {
      if (candidate !== '/images/') return candidate;
    }
  } catch {
    if (typeof imagekitUrl === 'string' && imagekitUrl.includes('/')) {
      const filename = imagekitUrl.split('/').pop() || '';
      const stripped = filename.replace(/\.[^.]+$/, '');
      const candidates = [
        `/images/${filename}`,
        `/images/${stripped}.jpeg`,
      ];
      for (const candidate of candidates) {
        if (candidate !== '/images/') return candidate;
      }
    }
  }
  return '/placeholder.png';
}

export function optimizeImageUrl(src, { width = 1200, quality = "auto", format = "webp" } = {}) {
  if (typeof src !== "string" || !src || src.startsWith("data:")) return src;
  if (!endpoint) return src;

  try {
    const isAbsoluteHttp = src.startsWith("http");
    const isLikelyImageKitUrl = src.includes("imagekit.io") || src.includes("ik.imagekit.io");

    if (!isAbsoluteHttp && !isLikelyImageKitUrl) {
      return src;
    }

    const url = new URL(src);
    const isImageKitUrl = url.hostname.includes("imagekit.io") || url.hostname.includes("ik.imagekit.io");
    if (!isImageKitUrl) return src;

    const hasExistingTransform = url.searchParams.has("tr");
    if (!hasExistingTransform) {
      url.searchParams.set("tr", `w-${width},q-${quality},f-${format}`);
    }
    return url.toString();
  } catch {
    return src;
  }
}

export { getLocalFallback };
