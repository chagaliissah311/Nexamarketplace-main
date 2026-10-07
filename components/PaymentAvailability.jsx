import { PAYMENT_MAINTENANCE_ENABLED, PAYMENT_MAINTENANCE_MESSAGE } from "@/lib/paymentMaintenance";

export default function PaymentAvailability({ children }) {
  if (!PAYMENT_MAINTENANCE_ENABLED) return children;

  return (
    <p role="status" className="my-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm font-medium text-amber-900">
      {PAYMENT_MAINTENANCE_MESSAGE}
    </p>
  );
}
