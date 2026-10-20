import StayDetailClient from "@/components/StayDetailClient";
import { isStayMockPaymentEnabled } from "@/modules/stays/stay-payment-mode.js";

export default async function StayDetailPage({ params }) {
  const { id } = await params;
  return <StayDetailClient productId={id} mockPaymentMode={isStayMockPaymentEnabled()} />;
}
