import { z } from "zod";
import { fundraisingAccess, fundraisingError, financeRoles, buildFundraisingCsv, buildFundraisingPdf, getFundraisingExport } from "@/modules/fundraising";

export const dynamic = "force-dynamic";
const querySchema = z.object({ type: z.enum(["donations", "payouts", "campaigns"]), format: z.enum(["csv", "pdf"]) });

export async function GET(request) {
  const actor = await fundraisingAccess(request, financeRoles, "exports");
  if (actor.response) return actor.response;
  try {
    const parsed = querySchema.parse(Object.fromEntries(new URL(request.url).searchParams));
    const report = await getFundraisingExport(parsed.type);
    const filename = `fundraising-${parsed.type}-${new Date().toISOString().slice(0, 10)}.${parsed.format}`;
    if (parsed.format === "csv") return new Response(buildFundraisingCsv(report), { headers: {
      "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "private, no-store",
    } });
    return new Response(buildFundraisingPdf(report), { headers: {
      "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "private, no-store",
    } });
  } catch (error) {
    if (error.name === "ZodError") return Response.json({ error: "Choose a valid export type and format" }, { status: 400 });
    return fundraisingError(error);
  }
}