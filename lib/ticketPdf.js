import { PDFDocument, StandardFonts, rgb, pushGraphicsState, popGraphicsState, moveTo, lineTo, appendBezierCurve, closePath, clip, endPath } from 'pdf-lib';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createTicketQrCode } from "@/lib/ticketQr";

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
  const headerHeight = 76 + titleLines.length * 31;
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
  const background = await pdf.embedJpg(await loadArtwork());
  page.drawImage(background, { x: 0, y: 0, width: 420, height });
  page.drawRectangle({ x: 0, y: height - headerHeight, width: 420, height: headerHeight, color: navy, opacity: .55 });
  roundedPanel(page, 1, 1, 418, height - 2, 21, { borderColor: gold, borderWidth: .8, borderOpacity: .55 });
  text('NexaAfriqa Event Ticket', 24, height - 40, 23, serif, gold);
  titleLines.forEach((value, i) => text(value, 24, height - 76 - i * 31, 28, serif));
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
  const image = await pdf.embedPng(Buffer.from(qrCode.split(',')[1], 'base64'));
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
  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const margin = 24;
  const gap = 8;
  const cols = 5;
  const rows = 2;
  const cellW = (pageWidth - margin * 2 - gap * (cols - 1)) / cols;
  const cellH = (pageHeight - margin * 2 - gap) / rows;
  for (let offset = 0; offset < tickets.length; offset += cols * rows) {
    const page = pdf.addPage([pageWidth, pageHeight]);
    const chunk = tickets.slice(offset, offset + cols * rows);
    for (let index = 0; index < chunk.length; index += 1) {
      const ticket = chunk[index];
      const x = margin + (index % cols) * (cellW + gap);
      const y = pageHeight - margin - Math.floor(index / cols) * (cellH + gap) - cellH;
      page.drawRectangle({ x, y, width: cellW, height: cellH, borderColor: gold, borderWidth: 0.8, borderDashArray: [3, 2] });
      const safeText = (value) => clean(value).slice(0, 80);
      const title = safeText(ticket.event?.title || "Event ticket");
      page.drawText(title.length > 28 ? `${title.slice(0, 26)}…` : title, { x: x + 7, y: y + cellH - 16, size: 7, font: bold, color: navy, maxWidth: cellW - 14 });
      page.drawText(safeText(ticket.tier?.name || "Ticket"), { x: x + 7, y: y + cellH - 29, size: 7, font: bold, color: gold, maxWidth: cellW - 14 });
      if (ticket.event?.venue) page.drawText(safeText(ticket.event.venue), { x: x + 7, y: y + cellH - 40, size: 5.5, font: regular, color: navy, maxWidth: cellW - 14 });
      page.drawText(safeText(ticket.ticketCode), { x: x + 7, y: y + 7, size: 6, font: bold, color: navy, maxWidth: cellW - 14 });
      const qrData = ticket.qrCode?.startsWith("data:image/png;base64,") ? ticket.qrCode : await createTicketQrCode(ticket.ticketCode);
      if (qrData?.startsWith("data:image/png;base64,")) {
        const qr = await pdf.embedPng(Uint8Array.from(Buffer.from(qrData.split(",")[1], "base64")));
        const size = Math.min(cellW - 18, 58);
        page.drawRectangle({ x: x + (cellW - size) / 2 - 3, y: y + 22, width: size + 6, height: size + 6, color: rgb(1, 1, 1) });
        page.drawImage(qr, { x: x + (cellW - size) / 2, y: y + 25, width: size, height: size });
      }
      const when = ticket.event?.startsAt ? new Intl.DateTimeFormat("en-KE", { dateStyle: "short", timeZone: "Africa/Nairobi" }).format(new Date(ticket.event.startsAt)) : "Date TBC";
      page.drawText(when, { x: x + 7, y: y + 16, size: 5.5, font: regular, color: navy, maxWidth: cellW - 14 });
    }
  }
  return pdf.save();
}
