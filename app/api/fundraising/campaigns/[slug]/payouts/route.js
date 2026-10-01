import { fundraisingAccess, fundraisingJson, fundraisingError, requestCreatorPayout } from "@/modules/fundraising";

export const dynamic = "force-dynamic";

export async function POST(request, { params }) {
  const actor = await fundraisingAccess(request, null, "payout-request");
  if (actor.response) return actor.response;
  try {
    const { slug } = await params;
    const body = await request.json();
    const payoutRequest = await requestCreatorPayout(actor.userId, slug, body);
    return fundraisingJson({ payoutRequest }, 201);
  } catch (error) {
    return fundraisingError(error);
  }
}
