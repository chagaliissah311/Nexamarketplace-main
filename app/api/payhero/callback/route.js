import { NextResponse } from "next/server";
import { getPayHeroTransactionStatus } from "@/lib/payhero";
import { settlePayHeroOrders } from "@/modules/payments";

function readCallback(payload) {
  const response = payload?.response || payload || {};
  return {
    reference: response.ExternalReference || response.external_reference || payload?.reference,
    status: String(response.Status || payload?.status || "").toUpperCase(),
    amount: response.Amount ?? response.amount,
    receipt: response.MpesaReceiptNumber || response.provider_reference,
    phone: response.Phone || response.phone_number,
  };
}

async function handle(request) {
  let payload = {};
  if (request.method === "GET") payload = Object.fromEntries(new URL(request.url).searchParams.entries());
  else payload = await request.json().catch(() => ({}));
  const callback = readCallback(payload);
  if (!callback.reference) return NextResponse.json({ error: "PayHero reference is required" }, { status: 400 });
  const status = callback.status === "SUCCESS" || callback.status === "SUCCESSFUL" || callback.status === "COMPLETED" ? callback : readCallback(await getPayHeroTransactionStatus(callback.reference));
  if (["FAILED", "CANCELLED"].includes(status.status)) return NextResponse.json({ received: true, settled: false });
  if (status.status !== "SUCCESS" && status.status !== "SUCCESSFUL" && status.status !== "COMPLETED") return NextResponse.json({ received: true, settled: false, status: status.status });
  const result = await settlePayHeroOrders(callback.reference, status.amount, status.receipt, status.phone);
  if (result.amountMismatch) return NextResponse.json({ error: "PayHero amount does not match the order" }, { status: 400 });
  return NextResponse.json({ received: true, ...result });
}

export async function GET(request) { return handle(request); }
export async function POST(request) { return handle(request); }