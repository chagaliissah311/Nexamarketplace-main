import { PAYMENTS_UNAVAILABLE_MESSAGE } from "@/lib/paymentProviders";

export async function POST() {
  return Response.json({ error: PAYMENTS_UNAVAILABLE_MESSAGE, code: "PAYMENT_PROVIDER_DISABLED" }, { status: 503 });
}
