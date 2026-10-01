const optimizedHosts = new Set(["ik.imagekit.io", "img.clerk.com"]);

export function canOptimizeFundraisingImage(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && (optimizedHosts.has(url.hostname) || url.hostname.endsWith(".clerkusercontent.com"));
  } catch {
    return false;
  }
}