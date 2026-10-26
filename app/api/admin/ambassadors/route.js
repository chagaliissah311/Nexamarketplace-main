import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/adminAuth";
import {
  getAdminAmbassadorAccounts,
  getAdminAmbassadorApplications,
  getAdminCommissionReport,
  recordAmbassadorPayout,
  updateAmbassadorForAdmin,
} from "@/modules/ambassadors";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/admin/ambassadors" });
const querySchema = z.object({
  view: z.enum(["applications", "accounts", "ledger"]).default("applications"),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  status: z.enum(["PENDING", "APPROVED", "PAID", "REVERSED"]).optional(),
  accountStatus: z.enum(["ACTIVE", "SUSPENDED"]).optional(),
  eventId: z.string().trim().min(1).max(128).optional(),
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
  format: z.enum(["json", "csv"]).default("json"),
}).refine((value) => !value.startDate || !value.endDate || value.startDate < value.endDate, {
  message: "Start date must precede end date",
});
const mutationSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("ambassador-status"),
    ambassadorId: z.string().trim().min(1).max(128),
    status: z.enum(["ACTIVE", "SUSPENDED"]),
    commissionRate: z.coerce.number().min(0).max(100).multipleOf(0.01).optional(),
  }),
  z.object({
    action: z.literal("payout"),
    commissionId: z.string().trim().min(1).max(128),
    paidReference: z.string().trim().min(1).max(100),
  }),
]);

export const dynamic = "force-dynamic";

export async function GET(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) return NextResponse.json({ error: admin.reason }, { status: 403 });
  const parsed = querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return NextResponse.json({ error: "Invalid ambassador report query" }, { status: 400 });
  try {
    if (parsed.data.view === "applications") {
      return NextResponse.json({ applications: await getAdminAmbassadorApplications(parsed.data.page) }, {
        headers: { "Cache-Control": "private, no-store" },
      });
    }
    if (parsed.data.view === "accounts") {
      return NextResponse.json({
        accounts: await getAdminAmbassadorAccounts({ page: parsed.data.page, status: parsed.data.accountStatus }),
      }, { headers: { "Cache-Control": "private, no-store" } });
    }
    const report = await getAdminCommissionReport({ ...parsed.data, exportCsv: parsed.data.format === "csv" });
    if (parsed.data.format === "csv") {
      return new NextResponse(report.csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="ambassador-commissions-${Date.now()}.csv"`,
          "Cache-Control": "private, no-store",
          "X-Export-Truncated": String(report.hasMore),
        },
      });
    }
    return NextResponse.json({ report }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    log.error({ err: error, adminId: admin.userId }, "Admin ambassador report failed");
    return NextResponse.json({ error: "Unable to load ambassador report" }, { status: 500 });
  }
}

export async function POST(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) return NextResponse.json({ error: admin.reason }, { status: 403 });
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const parsed = mutationSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid ambassador management request" }, { status: 400 });
  try {
    const result = parsed.data.action === "payout"
      ? await recordAmbassadorPayout({ ...parsed.data, actorId: admin.userId })
      : await updateAmbassadorForAdmin({ ...parsed.data, actorId: admin.userId });
    return NextResponse.json({ result });
  } catch (error) {
    const knownErrors = {
      AMBASSADOR_NOT_FOUND: [404, "Ambassador not found"],
      COMMISSION_NOT_FOUND: [404, "Commission not found"],
      COMMISSION_NOT_APPROVED: [409, "Only approved commissions can be marked paid"],
      COMMISSION_ALREADY_PAID: [409, "Commission has already been paid"],
      COMMISSION_NO_BALANCE: [409, "This commission has no payable balance after adjustments"],
    };
    const known = knownErrors[error.message];
    if (known) return NextResponse.json({ error: known[1] }, { status: known[0] });
    log.error({ err: error, adminId: admin.userId }, "Admin ambassador mutation failed");
    return NextResponse.json({ error: "Unable to update ambassador records" }, { status: 500 });
  }
}
