import qrcode from "qrcode";

export function eventQrPayload(slug, baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "https://nexaafriqa.com") {
  const safeSlug = encodeURIComponent(String(slug || "").trim());
  return `${String(baseUrl).replace(/\/$/, "")}/events/${safeSlug}`;
}

export async function createEventQrCode(slug, baseUrl) {
  return qrcode.toDataURL(eventQrPayload(slug, baseUrl), {
    width: 520,
    margin: 1,
    errorCorrectionLevel: "M",
  });
}
