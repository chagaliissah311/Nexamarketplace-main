import { resolveEventBranding, safeEventBrandLogoUrl, readBoundedBody } from "./eventBranding.js";

export const PAY_FIRST_TICKET_PAGE_SIZE = 10;
export const PAY_FIRST_PDF_TICKET_LIMIT = 500;

export function physicalTicketQrPayload(shortCode, siteUrl) {
  const base = validatePhysicalTicketQrBaseUrl(siteUrl);
  return `${base}/t/${encodeURIComponent(String(shortCode || "").trim())}`;
}

export function validatePhysicalTicketQrBaseUrl(siteUrl) {
  const value = String(siteUrl || "").trim().replace(/\/+$/, "");
  if (!value) throw new Error("Set NEXT_PUBLIC_BASE_URL to the production HTTPS site URL before generating ticket PDFs.");
  let parsed;
  try { parsed = new URL(value); } catch { throw new Error("NEXT_PUBLIC_BASE_URL must be a valid production HTTPS URL."); }
  const host = parsed.hostname.toLowerCase();
  if (parsed.protocol !== "https:" || host === "localhost" || host === "127.0.0.1" || host === "::1"
    || host === "vercel.app" || host.endsWith(".vercel.app") || host.includes("preview")) {
    throw new Error("Ticket PDFs require the canonical production HTTPS URL; localhost and preview hosts are not allowed.");
  }
  return parsed.origin;
}

export function payFirstPdfFilename(eventTitle, tierName, batchNumber, partNumber = null) {
  const safeEvent = String(eventTitle || "EVENT")
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-|-$/g, "")
    .toUpperCase() || "EVENT";
  const safeTier = String(tierName || "TICKET")
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-|-$/g, "")
    .toUpperCase() || "TICKET";
  const batch = Math.max(1, Math.round(Number(batchNumber) || 1));
  return `${safeEvent}-${safeTier}-batch${batch}${partNumber ? `-part${partNumber}` : ""}.pdf`;
}

export function splitPhysicalTicketPdfChunks(tickets) {
  const chunks = [];
  for (let index = 0; index < tickets.length; index += PAY_FIRST_PDF_TICKET_LIMIT) {
    chunks.push(tickets.slice(index, index + PAY_FIRST_PDF_TICKET_LIMIT));
  }
  return chunks;
}

function cleanPdfText(value) {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function fitText(font, value, size, maxWidth) {
  const text = cleanPdfText(value);
  if (font.widthOfTextAtSize(text, size) <= maxWidth) return [text];
  const lines = [];
  let line = "";
  for (const word of text.split(" ")) {
    const candidate = `${line} ${word}`.trim();
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      line = candidate;
    } else {
      if (line) lines.push(line);
      let part = "";
      for (const character of word) {
        if (font.widthOfTextAtSize(`${part}${character}`, size) > maxWidth) {
          if (part) lines.push(part);
          part = character;
        } else {
          part += character;
        }
      }
      line = part;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export async function buildPayFirstTicketPdf({
  tickets,
  event,
  tierName,
  tierPriceKes,
  siteUrl,
  onProgress,
}) {
  if (!tickets?.length) throw new Error("No saved physical ticket codes are available.");
  const qrBaseUrl = validatePhysicalTicketQrBaseUrl(siteUrl);
  const [{ PDFDocument, StandardFonts, rgb }, qrcodeModule] = await Promise.all([
    import("pdf-lib"),
    import("qrcode"),
  ]);
  const qrcode = qrcodeModule.default || qrcodeModule;
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const serif = await pdf.embedFont(StandardFonts.TimesRomanBold);
  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const margin = 24;
  const gap = 8;
  const cols = 5;
  const rows = 2;
  const cellW = (pageWidth - margin * 2 - gap * (cols - 1)) / cols;
  const cellH = (pageHeight - margin * 2 - gap) / rows;
  const navy = rgb(0.035, 0.075, 0.14);
  const gold = rgb(0.83, 0.69, 0.40);
  const paleGold = rgb(0.97, 0.84, 0.57);
  const white = rgb(0.97, 0.96, 0.92);
  let artworkImage = null;
  try {
    const response = await fetch("/images/tickets/gold-arts-background.jpg");
    if (response.ok) {
      const sourceBytes = new Uint8Array(await response.arrayBuffer());
      try {
        const bitmap = await createImageBitmap(new Blob([sourceBytes], { type: "image/jpeg" }));
        const cropX = Math.round(bitmap.width * 0.24);
        const cropY = Math.round(bitmap.height * 0.08);
        const cropWidth = bitmap.width - cropX;
        const cropHeight = Math.min(bitmap.height - cropY, Math.round(cropWidth / 0.82));
        const canvas = document.createElement("canvas");
        canvas.width = 820;
        canvas.height = 1000;
        const context = canvas.getContext("2d");
        context.drawImage(
          bitmap,
          cropX,
          cropY,
          cropWidth,
          cropHeight,
          0,
          0,
          canvas.width,
          canvas.height,
        );
        bitmap.close();
        const cropped = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.94));
        artworkImage = await pdf.embedJpg(cropped ? new Uint8Array(await cropped.arrayBuffer()) : sourceBytes);
      } catch {
        artworkImage = await pdf.embedJpg(sourceBytes);
      }
    }
  } catch {}

  const eventTitle = cleanPdfText(event?.title || "LIVE EVENT");
  const branding = resolveEventBranding(event);
  const organizerName = cleanPdfText(branding.name);
  const venue = cleanPdfText(event?.venue || "Venue to be confirmed");
  pdf.setTitle(eventTitle);
  pdf.setSubject(`${eventTitle} — ${venue}`);
  pdf.setKeywords([eventTitle, venue, cleanPdfText(tierName), "Physical ticket"]);

  const startsAt = new Date(event?.startsAt || "");
  const dateLabel = Number.isNaN(startsAt.getTime())
    ? "DATE TO BE CONFIRMED"
    : new Intl.DateTimeFormat("en-KE", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "Africa/Nairobi",
    }).format(startsAt).toUpperCase();

  let organizerLogo = null;
  const logoUrl = safeEventBrandLogoUrl(branding.logo);
  if (logoUrl) {
    try {
      const response = await fetch(logoUrl, { signal: AbortSignal.timeout(2500), redirect: "error" });
      const type = response.headers.get("content-type")?.split(";")[0].toLowerCase();
      const length = Number(response.headers.get("content-length"));
      if (response.ok && (type === "image/png" || type === "image/jpeg") && (!Number.isFinite(length) || length <= 1_500_000)) {
        const bytes = await readBoundedBody(response, 1_500_000);
        if (bytes) organizerLogo = type === "image/png" ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
      }
    } catch {}
  }

  const centerText = (page, value, centerX, y, size, font, color, maxWidth = cellW - 16) => {
    const lines = fitText(font, value, size, maxWidth);
    lines.slice(0, 2).forEach((line, index) => {
      page.drawText(line, {
        x: centerX - font.widthOfTextAtSize(line, size) / 2,
        y: y - index * (size + 2),
        size,
        font,
        color,
      });
    });
  };
  const centerLine = (page, value, centerX, y, size, font, color) => {
    page.drawText(value, {
      x: centerX - font.widthOfTextAtSize(value, size) / 2,
      y,
      size,
      font,
      color,
    });
  };

  for (let offset = 0; offset < tickets.length; offset += PAY_FIRST_TICKET_PAGE_SIZE) {
    const page = pdf.addPage([pageWidth, pageHeight]);
    const chunk = tickets.slice(offset, offset + PAY_FIRST_TICKET_PAGE_SIZE);
    for (let index = 0; index < chunk.length; index += 1) {
      const ticket = chunk[index];
      const x = margin + (index % cols) * (cellW + gap);
      const row = Math.floor(index / cols);
      const y = pageHeight - margin - row * (cellH + gap) - cellH;
      const centerX = x + cellW / 2;

      page.drawRectangle({ x, y, width: cellW, height: cellH, color: navy });
      page.drawRectangle({
        x,
        y,
        width: cellW,
        height: cellH,
        borderColor: paleGold,
        borderWidth: 0.75,
        borderDashArray: [3, 2],
      });
      page.drawRectangle({
        x: x + 3,
        y: y + 3,
        width: cellW - 6,
        height: cellH - 6,
        borderColor: gold,
        borderWidth: 0.45,
        borderOpacity: 0.8,
      });

      if (organizerLogo) {
        const scale = Math.min(20 / organizerLogo.width, 20 / organizerLogo.height);
        page.drawImage(organizerLogo, { x: centerX - organizerLogo.width * scale / 2, y: y + cellH - 34, width: organizerLogo.width * scale, height: organizerLogo.height * scale });
      }
      centerText(page, organizerName.toUpperCase(), centerX, y + cellH - 48, 7.2, bold, paleGold);
      const eventTitleLines = fitText(serif, eventTitle.toUpperCase(), 15, cellW - 16).slice(0, 3);
      eventTitleLines.forEach((line, lineIndex) => {
        centerLine(page, line, centerX, y + cellH - 70 - lineIndex * 19, 15, serif, white);
      });

      const tierText = fitText(bold, tierName, 10, cellW - 16)[0] || "TICKET";
      const tierY = y + cellH - 122;
      page.drawRectangle({
        x: x + 8,
        y: tierY - 8,
        width: cellW - 16,
        height: 20,
        color: gold,
      });
      centerText(page, tierText.toUpperCase(), centerX, tierY - 3, 9.5, bold, navy);

      const artWidth = cellW - 12;
      const artHeight = artworkImage ? Math.min(112, artWidth / 0.82) : 92;
      const artX = centerX - artWidth / 2;
      const artY = y + 140;
      page.drawRectangle({
        x: artX - 2,
        y: artY - 2,
        width: artWidth + 4,
        height: artHeight + 4,
        borderColor: gold,
        borderWidth: 0.45,
      });
      if (artworkImage) {
        page.drawImage(artworkImage, {
          x: artX,
          y: artY,
          width: artWidth,
          height: artHeight,
          opacity: 0.78,
        });
      }
      const venueLines = fitText(bold, venue, 7, artWidth - 8).slice(0, 3);
      const overlayHeight = 18 + venueLines.length * 8;
      page.drawRectangle({
        x: artX,
        y: artY,
        width: artWidth,
        height: overlayHeight,
        color: navy,
        opacity: 0.9,
      });
      const dateY = artY + 5;
      centerLine(page, dateLabel, centerX, dateY, 6.5, bold, paleGold);
      venueLines.forEach((line, lineIndex) => {
        centerLine(page, line.toUpperCase(), centerX, dateY + 10 + (venueLines.length - lineIndex - 1) * 8, 7, bold, white);
      });
      centerText(page, "SCAN TO PAY OR ENTER", centerX, y + 125, 7.6, bold, paleGold);

      const payload = physicalTicketQrPayload(ticket.shortCode, qrBaseUrl);
      const qrDataUrl = await qrcode.toDataURL(payload, {
        width: 260,
        margin: 1,
        errorCorrectionLevel: "M",
      });
      const qrImage = await pdf.embedPng(Uint8Array.from(Buffer.from(qrDataUrl.split(",")[1], "base64")));
      const qrSize = Math.min(cellW - 30, 58);
      const qrX = centerX - qrSize / 2;
      const qrY = y + 49;
      page.drawRectangle({ x: qrX - 5, y: qrY - 5, width: qrSize + 10, height: qrSize + 10, color: white });
      page.drawImage(qrImage, { x: qrX, y: qrY, width: qrSize, height: qrSize });

      centerText(page, String(ticket.shortCode).toUpperCase(), centerX, y + 35, 7.2, bold, white);
      centerText(page, `KSH ${Number(tierPriceKes).toLocaleString("en-KE")}`, centerX, y + 20, 8, bold, paleGold);
      centerText(page, "Powered by NexaAfriqa", centerX, y + 9, 4.2, regular, paleGold);
      onProgress?.(Math.min(tickets.length, offset + index + 1), tickets.length);
    }
  }

  return pdf.save();
}
