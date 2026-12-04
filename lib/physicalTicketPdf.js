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

export function payFirstPdfFilename(tierName, batchNumber, partNumber = null) {
  const safeTier = String(tierName || "TICKET")
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-|-$/g, "")
    .toUpperCase() || "TICKET";
  const batch = Math.max(1, Math.round(Number(batchNumber) || 1));
  return `CAMPUS-GOT-TALENT-${safeTier}-batch${batch}${partNumber ? `-part${partNumber}` : ""}.pdf`;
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
  const muted = rgb(0.70, 0.75, 0.80);
  let artworkImage = null;
  try {
    const response = await fetch("/images/tickets/gold-arts-background.jpg");
    if (response.ok) artworkImage = await pdf.embedJpg(new Uint8Array(await response.arrayBuffer()));
  } catch {}

  const venue = cleanPdfText(event?.venue || "Venue to be confirmed");
  pdf.setTitle("Campus Got Talent");
  pdf.setSubject(`Campus Got Talent — ${venue}`);
  pdf.setKeywords([venue, cleanPdfText(tierName), "Physical ticket"]);

  const startsAt = new Date(event?.startsAt || "");
  const dateLabel = Number.isNaN(startsAt.getTime())
    ? "DATE TO BE CONFIRMED"
    : new Intl.DateTimeFormat("en-KE", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "Africa/Nairobi",
    }).format(startsAt).toUpperCase();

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

      centerText(page, "NEXAFRIQA / LIVE EVENT", centerX, y + cellH - 23, 5.5, bold, paleGold);
      centerText(page, "CAMPUS", centerX, y + cellH - 48, 15, serif, white);
      centerText(page, "GOT / TALENT", centerX, y + cellH - 66, 15, serif, white);

      const tierText = fitText(bold, tierName, 9, cellW - 16)[0] || "TICKET";
      const tierY = y + cellH - 96;
      page.drawRectangle({
        x: x + 8,
        y: tierY - 8,
        width: cellW - 16,
        height: 18,
        color: gold,
      });
      centerText(page, tierText.toUpperCase(), centerX, tierY - 3, 8.5, bold, navy);

      const artWidth = cellW - 16;
      const artHeight = artworkImage ? Math.min(90, artWidth * 0.72) : 74;
      const artX = centerX - artWidth / 2;
      const artY = y + 126;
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
      const venueLines = fitText(bold, venue, 6.2, artWidth - 8).slice(0, 3);
      const venueBottom = artY - 14;
      venueLines.forEach((line, lineIndex) => {
        centerText(page, line.toUpperCase(), centerX, venueBottom - lineIndex * 8, 6.2, bold, white);
      });
      centerText(page, dateLabel, centerX, venueBottom - venueLines.length * 8 - 7, 5.8, regular, paleGold);
      centerText(page, "SCAN TO PAY OR ENTER", centerX, y + 112, 6.2, bold, paleGold);

      const payload = physicalTicketQrPayload(ticket.shortCode, qrBaseUrl);
      const qrDataUrl = await qrcode.toDataURL(payload, {
        width: 260,
        margin: 1,
        errorCorrectionLevel: "M",
      });
      const qrImage = await pdf.embedPng(Uint8Array.from(Buffer.from(qrDataUrl.split(",")[1], "base64")));
      const qrSize = Math.min(cellW - 30, 56);
      const qrX = centerX - qrSize / 2;
      const qrY = y + 43;
      page.drawRectangle({ x: qrX - 5, y: qrY - 5, width: qrSize + 10, height: qrSize + 10, color: white });
      page.drawImage(qrImage, { x: qrX, y: qrY, width: qrSize, height: qrSize });

      centerText(page, String(ticket.shortCode).toUpperCase(), centerX, y + 31, 5.4, bold, white);
      centerText(page, `KSH ${Number(tierPriceKes).toLocaleString("en-KE")}`, centerX, y + 19, 6.2, bold, paleGold);
      onProgress?.(Math.min(tickets.length, offset + index + 1), tickets.length);
    }
  }

  return pdf.save();
}
