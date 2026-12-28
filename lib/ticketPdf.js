import { PDFDocument, StandardFonts, rgb, pushGraphicsState, popGraphicsState, moveTo, lineTo, appendBezierCurve, closePath, clip, endPath } from 'pdf-lib';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createTicketQrCode } from "./ticketQr.js";
import { resolveEventBranding, fetchEventBrandLogo } from "./eventBranding.js";

let artwork;
function loadArtwork() {
  artwork ??= readFile(path.join(process.cwd(), 'public', 'images', 'tickets', 'gold-arts-background.jpg')).catch((error) => {
    artwork = undefined;
    throw error;
  });
  return artwork;
}

function roundedPanel(page, x, y, width, height, radius, options) {
  page.drawSvgPath(`M ${radius} 0 H ${width - radius} Q ${width} 0 ${width} ${radius} V ${height - radius} Q ${width} ${height} ${width - radius} ${height} H ${radius} Q 0 ${height} 0 ${height - radius} V ${radius} Q 0 0 ${radius} 0 Z`, { x, y: y + height, ...options });
}

const navy = rgb(.035, .075, .14);
const gold = rgb(.83, .69, .40);
const white = rgb(.97, .96, .92);
const muted = rgb(.70, .75, .80);

function clean(value) {
  return String(value ?? '').normalize('NFKD').replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/[^\x20-\x7E]/g, ' ').replace(/\s+/g, ' ').trim();
}

// Wrap by font metrics, including long receipt IDs and unbroken words.
function linesFor(value, font, size, width) {
  const lines = [];
  let line = '';
  for (const word of clean(value).split(' ')) {
    if (font.widthOfTextAtSize(`${line} ${word}`.trim(), size) <= width) {
      line = `${line} ${word}`.trim();
      continue;
    }
    if (line) lines.push(line);
    line = '';
    for (const character of word) {
      if (font.widthOfTextAtSize(line + character, size) > width) {
        lines.push(line);
        line = '';
      }
      line += character;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export async function buildTicketPdf(ticket, qrCode) {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const serif = await pdf.embedFont(StandardFonts.TimesRomanBold);
  const title = clean(ticket.event?.title || 'Event ticket');
  const brand = resolveEventBranding(ticket.event);
  const brandName = clean(brand.name);
  const titleLines = linesFor(title.toUpperCase(), serif, 28, 310);
  const startsAt = new Date(ticket.event?.startsAt || '');
  const date = Number.isNaN(startsAt.getTime()) ? 'Date to be confirmed' : new Intl.DateTimeFormat('en-KE', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Nairobi',
  }).format(startsAt) + ' EAT';
  const receipt = ticket.order?.mpesaReceipt || ticket.order?.pesapalTrackingId || ticket.order?.invoiceCode || ticket.order?.id || 'Paid';
  const rows = [
    ['EVENT', title.toUpperCase(), true],
    ['TICKET', ticket.ticketCode, true],
    ['TIER', ticket.tier?.name || 'General Admission', true],
    ['ATTENDEE', ticket.attendeeName || ticket.user?.name || 'Guest'],
    ['DATE & TIME', date],
    ['VENUE', ticket.event?.venue || 'To be confirmed'],
    ...(ticket.seatLabel ? [['SEAT', ticket.seatLabel]] : []),
    ['RECEIPT', receipt],
  ].map(([label, value, highlighted]) => ({ label, highlighted, lines: linesFor(value, label === 'EVENT' ? bold : regular, label === 'EVENT' ? 18 : 13, label === 'RECEIPT' ? 340 : 170) }));
  const instructions = linesFor(ticket.event?.venueInstructions || '', regular, 10, 342);
  const brandLines = linesFor(brandName, bold, 16, 280).slice(0, 2);
  const headerHeight = 126 + brandLines.length * 18 + titleLines.length * 20;
  const bodyHeight = rows.reduce((sum, row) => sum + 29 + row.lines.length * (row.label === 'EVENT' ? 21 : 17), 0) + 26;
  const footerHeight = 238 + instructions.length * 14;
  const height = headerHeight + bodyHeight + footerHeight;
  const page = pdf.addPage([420, height]);
  pdf.setTitle(`${title} - ${ticket.ticketCode}`);
  pdf.setAuthor('NexaAfriqa');
  const text = (value, x, y, size = 10, font = regular, color = white) => page.drawText(value, { x, y, size, font, color });
  const line = (x1, y1, x2, y2, opacity = 1) => page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, color: gold, thickness: .8, opacity });
  // Clip artwork and panels to the rounded ticket silhouette.
  page.pushOperators(pushGraphicsState(), moveTo(22, 0), lineTo(398, 0),
    appendBezierCurve(410, 0, 420, 10, 420, 22), lineTo(420, height - 22),
    appendBezierCurve(420, height - 10, 410, height, 398, height), lineTo(22, height),
    appendBezierCurve(10, height, 0, height - 10, 0, height - 22), lineTo(0, 22),
    appendBezierCurve(0, 10, 10, 0, 22, 0), closePath(), clip(), endPath());
  const background = await pdf.embedJpg(Uint8Array.from(await loadArtwork()));
  page.drawImage(background, { x: 0, y: 0, width: 420, height });
  page.drawRectangle({ x: 0, y: height - headerHeight, width: 420, height: headerHeight, color: navy, opacity: .55 });
  roundedPanel(page, 1, 1, 418, height - 2, 21, { borderColor: gold, borderWidth: .8, borderOpacity: .55 });
  const logo = await fetchEventBrandLogo(brand.logo);
  let brandX = 24;
  if (logo) {
    try {
      const image = logo.type === 'image/png' ? await pdf.embedPng(logo.bytes) : await pdf.embedJpg(logo.bytes);
      const scale = Math.min(42 / image.width, 42 / image.height);
      page.drawImage(image, { x: 24, y: height - 59, width: image.width * scale, height: image.height * scale });
      brandX = 76;
    } catch {}
  }
  brandLines.forEach((value, i) => text(value, brandX, height - 36 - i * 18, 16, bold, gold));
  titleLines.forEach((value, i) => text(value, 24, height - 78 - i * 20, 20, serif));
  text('Powered by NexaAfriqa', 24, height - 88 - titleLines.length * 20, 8, regular, muted);
  // Small gold brand ornament, separate from event-specific content.
  line(367, height - 29, 375, height - 38);
  line(375, height - 38, 383, height - 27);
  line(383, height - 27, 391, height - 38);
  line(391, height - 38, 399, height - 29);
  for (let i = 0; i < 3; i++) line(368, height - 43 - i * 5, 398, height - 43 - i * 5);
  text('NEXA', 367, height - 71, 11, bold, gold);
  text('AFRIQA', 367, height - 83, 8, bold, gold);
  let y = height - headerHeight - 25;
  for (const row of rows) {
    const eventRow = row.label === 'EVENT';
    const size = eventRow ? 18 : 13;
    const leading = eventRow ? 21 : 17;
    text(row.label, 30, y, 10, regular, white);
    const boxHeight = row.lines.length * leading + 10;
    const width = row.label === 'RECEIPT' ? 360 : 190;
    const bottom = y - boxHeight - 5;
    roundedPanel(page, 24, bottom, width, boxHeight, 5, { color: row.highlighted ? gold : navy, opacity: row.highlighted ? 1 : .92 });
    if (row.highlighted) {
      // Fine inset border and a highlight give the gold panels a foil finish.
      roundedPanel(page, 26, bottom + 2, width - 4, boxHeight - 4, 4, { borderColor: rgb(.99, .87, .58), borderWidth: .65 });
      line(30, bottom + boxHeight - 3, 24 + width - 6, bottom + boxHeight - 3, .8);
      if (row.label === 'TIER') {
        for (const x of [24, 214]) page.drawCircle({ x, y: bottom + boxHeight / 2, size: 5, color: navy });
      }
    }
    row.lines.forEach((value, i) => text(value, 34, y - 22 - i * leading, size, eventRow ? bold : regular, row.highlighted ? navy : white));
    y -= 29 + row.lines.length * leading;
  }
  // Detached-looking admission stub with an unobstructed QR quiet zone.
  page.drawRectangle({ x: 0, y: 0, width: 420, height: footerHeight, color: navy, opacity: .38 });
  page.drawLine({ start: { x: 13, y: footerHeight }, end: { x: 407, y: footerHeight }, color: white, thickness: 1.3, dashArray: [5, 5] });
  for (const x of [0, 420]) page.drawCircle({ x, y: footerHeight, size: 12, color: rgb(1, 1, 1) });
  const qrY = footerHeight - 167;
  page.drawRectangle({ x: 139, y: qrY - 5, width: 142, height: 142, borderColor: gold, borderWidth: 1 });
  page.drawRectangle({ x: 144, y: qrY, width: 132, height: 132, color: rgb(1, 1, 1) });
  const image = await pdf.embedPng(Uint8Array.from(Buffer.from(qrCode.split(',')[1], 'base64')));
  page.drawImage(image, { x: 148, y: qrY + 4, width: 124, height: 124 });
  text('PRESENT AT', 33, qrY + 73, 10, serif, gold);
  text('ENTRANCE', 36, qrY + 59, 10, serif, gold);
  text('PRESENT AT', 304, qrY + 73, 10, serif, gold);
  text('ENTRANCE', 309, qrY + 59, 10, serif, gold);
  const center = (value, baseline, size, font = regular, color = white) => text(value, (420 - font.widthOfTextAtSize(value, size)) / 2, baseline, size, font, color);
  center('Present this ticket and QR code at the entrance.', qrY - 26, 10);
  center('QR codes permit one check-in only.', qrY - 41, 10);
  instructions.forEach((value, i) => center(value, qrY - 62 - i * 14, 10, regular, muted));
  page.pushOperators(popGraphicsState());
  return pdf.save();
}

// A4 contact sheet for printing and cutting. Each row stays together because
// tickets are drawn inside one page rather than flowed as text.
export async function buildTicketSheetPdf(tickets) {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const display = await pdf.embedFont(StandardFonts.TimesRomanBold);
  const artwork = await pdf.embedJpg(Uint8Array.from(await loadArtwork()));
  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const margin = 24;
  const gap = 8;
  const cols = 5;
  const rows = 2;
  const cellW = (pageWidth - margin * 2 - gap * (cols - 1)) / cols;
  const cellH = (pageHeight - margin * 2 - gap) / rows;
  const ink = rgb(.025, .035, .06);
  const red = rgb(.48, .075, .095);
  const paleGold = rgb(.97, .84, .57);
  const line = (page, x1, y1, x2, y2, color = gold, thickness = .6, opacity = 1) =>
    page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, color, thickness, opacity });
  const centerText = (page, value, centerX, y, size, font, color, maxWidth = cellW - 16) => {
    const safe = clean(value);
    const width = font.widthOfTextAtSize(safe, size);
    const fitted = width <= maxWidth ? safe : (() => {
      let result = safe;
      while (result.length > 1 && font.widthOfTextAtSize(`${result.slice(0, -1)}...`, size) > maxWidth) result = result.slice(0, -1);
      return `${result}...`;
    })();
    page.drawText(fitted, { x: centerX - font.widthOfTextAtSize(fitted, size) / 2, y, size, font, color });
  };
  const dateLabel = (value) => {
    const date = new Date(value || "");
    if (Number.isNaN(date.getTime())) return "DATE TO BE CONFIRMED";
    return new Intl.DateTimeFormat("en-KE", { day: "2-digit", month: "short", year: "numeric", timeZone: "Africa/Nairobi" })
      .format(date).toUpperCase();
  };
  for (let offset = 0; offset < tickets.length; offset += cols * rows) {
    const page = pdf.addPage([pageWidth, pageHeight]);
    const chunk = tickets.slice(offset, offset + cols * rows);
    for (let index = 0; index < chunk.length; index += 1) {
      const ticket = chunk[index];
      const x = margin + (index % cols) * (cellW + gap);
      const y = pageHeight - margin - Math.floor(index / cols) * (cellH + gap) - cellH;
      const centerX = x + cellW / 2;
      page.drawRectangle({ x, y, width: cellW, height: cellH, color: ink });
      // Low-contrast stage beams and a red glow give the ticket a cinematic
      // background while keeping the printed event details easy to read.
      page.drawSvgPath(`M 0 0 L ${cellW * .44} ${cellH * .54} L 0 ${cellH * .8} Z`, { x, y, color: gold, opacity: .08 });
      page.drawSvgPath(`M 0 0 L ${cellW * .5} ${cellH * .48} L ${cellW} ${cellH * .7} L ${cellW} 0 Z`, { x, y, color: red, opacity: .09 });
      for (let ray = 0; ray < 4; ray += 1) {
        line(page, x + cellW * .5, y + cellH * .48, x + 7 + ray * 7, y + cellH * .69, gold, .35, .18);
        line(page, x + cellW * .5, y + cellH * .48, x + cellW - 7 - ray * 7, y + cellH * .69, red, .35, .2);
      }
      // Dashed cut line plus fine inner frame, matching the printable reference.
      page.drawRectangle({ x, y, width: cellW, height: cellH, borderColor: paleGold, borderWidth: .75, borderDashArray: [3, 2] });
      page.drawRectangle({ x: x + 3, y: y + 3, width: cellW - 6, height: cellH - 6, borderColor: gold, borderWidth: .45, borderOpacity: .8 });
      page.drawRectangle({ x: x + 5, y: y + cellH - 7, width: cellW - 10, height: 1.2, color: red });

      const brand = resolveEventBranding(ticket.event);
      const brandLogo = await fetchEventBrandLogo(brand.logo);
      let logoWidth = 0;
      if (brandLogo) {
        try {
          const image = brandLogo.type === 'image/png' ? await pdf.embedPng(brandLogo.bytes) : await pdf.embedJpg(brandLogo.bytes);
          const scale = Math.min(16 / image.width, 16 / image.height);
          logoWidth = image.width * scale;
          page.drawImage(image, { x: x + 7, y: y + cellH - 29, width: logoWidth, height: image.height * scale });
        } catch {}
      }
      centerText(page, clean(brand.name), centerX + (logoWidth ? 4 : 0), y + cellH - 23, 5.5, bold, paleGold, cellW - 16 - (logoWidth ? 20 : 0));
      line(page, centerX - 23, y + cellH - 29, centerX + 23, y + cellH - 29, gold, .45, .8);
      const title = clean(ticket.event?.title || "Event ticket").toUpperCase();
      const titleLines = linesFor(title, display, 15, cellW - 16).slice(0, 4);
      const titleTop = y + cellH - 53;
      titleLines.forEach((value, lineIndex) => centerText(page, value, centerX, titleTop - lineIndex * 18, 15, display, white));
      const tierName = clean(ticket.tier?.name || "General admission").toUpperCase();
      const tierLines = linesFor(tierName, bold, 9, cellW - 16).slice(0, 2);
      const tierTop = titleTop - titleLines.length * 18 - 5;
      const badgeHeight = Math.max(18, tierLines.length * 10 + 8);
      page.drawRectangle({ x: x + 8, y: tierTop - badgeHeight + 3, width: cellW - 16, height: badgeHeight, color: gold, opacity: .96 });
      page.drawRectangle({ x: x + 9.5, y: tierTop - badgeHeight + 4.5, width: cellW - 19, height: badgeHeight - 3, borderColor: paleGold, borderWidth: .45 });
      tierLines.forEach((value, lineIndex) => centerText(page, value, centerX, tierTop - 10 - lineIndex * 10, 9, bold, ink));

      const detailsTop = tierTop - badgeHeight - 14;
      const venueLines = linesFor(ticket.event?.venue || "Venue to be confirmed", regular, 6.5, cellW - 18).slice(0, 3);
      const eventDate = dateLabel(ticket.event?.startsAt);

      // Reuse the site's existing gold arts artwork as a contained, low-contrast
      // centerpiece. It adds texture without replacing event-specific copy.
      const artWidth = cellW - 14;
      const artHeight = artWidth * (artwork.height / artwork.width);
      const artX = centerX - artWidth / 2;
      const artY = y + 128;
      page.drawRectangle({ x: artX - 2, y: artY - 2, width: artWidth + 4, height: artHeight + 4, color: ink, borderColor: gold, borderWidth: .45, borderOpacity: .55 });
      page.drawImage(artwork, { x: artX, y: artY, width: artWidth, height: artHeight, opacity: .78 });
      venueLines.forEach((value, lineIndex) => centerText(page, value.toUpperCase(), centerX, detailsTop - lineIndex * 8, 6.5, bold, white));
      centerText(page, eventDate, centerX, detailsTop - venueLines.length * 8 - 8, 6, regular, paleGold);
      centerText(page, "SCAN TO ENTER", centerX, y + 112, 6.5, bold, paleGold);

      const qrData = ticket.qrCode?.startsWith("data:image/png;base64,") ? ticket.qrCode : await createTicketQrCode(ticket.ticketCode);
      if (qrData?.startsWith("data:image/png;base64,")) {
        const qr = await pdf.embedPng(Uint8Array.from(Buffer.from(qrData.split(",")[1], "base64")));
        const size = Math.min(cellW - 30, 56);
        const qrX = centerX - size / 2;
        const qrY = y + 43;
        page.drawRectangle({ x: qrX - 5, y: qrY - 5, width: size + 10, height: size + 10, color: rgb(1, 1, 1) });
        page.drawImage(qr, { x: qrX, y: qrY, width: size, height: size });
      }
      const code = clean(ticket.ticketCode).toUpperCase();
      const codeSplit = code.length > 18 ? [code.slice(0, 16), code.slice(16)] : [code];
      centerText(page, "TICKET CODE", centerX, y + 31, 4.8, regular, muted);
      codeSplit.forEach((part, partIndex) => centerText(page, part, centerX, y + 22 - partIndex * 7, 5.2, bold, white));
      centerText(page, "Powered by NexaAfriqa", centerX, y + 9, 4.2, regular, muted);
    }
  }
  return pdf.save();
}
