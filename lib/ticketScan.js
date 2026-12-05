export function extractTicketCode(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  if (/^https?:\/\//i.test(text) || text.startsWith("/")) {
    try {
      const url = new URL(text, "https://nexaafriqa.com");
      const match = url.pathname.match(/^\/(?:check-in|t)\/([^/]+)\/?$/);
      return match ? decodeURIComponent(match[1]) : "";
    } catch { return ""; }
  }
  return /^[a-z0-9_-]+$/i.test(text) ? text : "";
}
