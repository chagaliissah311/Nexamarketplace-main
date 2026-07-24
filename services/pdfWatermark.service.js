import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import logger from "../lib/logger";

export async function addWatermarkToPdf(buffer, watermarkText = "NexaAfrica") {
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
    return Buffer.from(watermarkedPdf);
  } catch (error) {
    logger.error({ err: error }, "Failed to watermark PDF");
    return buffer;
  }
}
