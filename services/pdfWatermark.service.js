import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import logger from "../lib/logger";

function isValidPdf(buffer) {
  if (!buffer || !Buffer.isBuffer(buffer)) return false;
  return buffer.length >= 5 && buffer.toString("utf8", 0, 5) === "%PDF-";
}

export async function addWatermarkToPdf(buffer, watermarkText = "NexaAfriqa") {
  if (!isValidPdf(buffer)) {
    return buffer;
  }

  try {
    const pdfDoc = await PDFDocument.load(new Uint8Array(buffer));
    const pages = pdfDoc.getPages();

    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

    pages.forEach((page) => {
      const { width, height } = page.getSize();
      const fontSize = 32;
      const textWidth = font.widthOfTextAtSize(watermarkText, fontSize);

      const x = (width - textWidth) / 2;
      const y = height / 2;

      page.drawText(watermarkText, {
        x,
        y,
        size: fontSize,
        font,
        color: rgb(0.65, 0.65, 0.65),
        opacity: 0.25,
        rotate: { type: "degrees", angle: -35 },
      });
    });

    const watermarkedPdf = await pdfDoc.save();
    const result = Buffer.from(watermarkedPdf);
    if (!isValidPdf(result)) {
      logger.warn({ key: watermarkText }, "Watermarked PDF failed validation; falling back to original");
      return buffer;
    }
    return result;
  } catch (error) {
    logger.error({ err: error }, "Failed to watermark PDF");
    return buffer;
  }
}
