import { NextResponse } from "next/server";
import { getAvailablePaymentProviders } from "@/lib/paymentProviderAvailability";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ providers: getAvailablePaymentProviders() }, {
    headers: { "Cache-Control": "no-store" },
  });
}
