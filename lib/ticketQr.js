import qrcode from "qrcode";

export function ticketQrPayload(ticketCode) {
  return `https://nexaafriqa.com/check-in/${encodeURIComponent(String(ticketCode || "").trim())}`;
}

export function createTicketQrCode(ticketCode) {
  return qrcode.toDataURL(ticketQrPayload(ticketCode));
}
