import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ServiceBookingPaymentReviewsPage from "@/app/admin/service-booking-payments/page.jsx";

vi.mock("react-hot-toast", () => ({ default: { success: vi.fn(), error: vi.fn() } }));
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const payment = {
  id: "payment-1", type: "DEPOSIT", amount: 5000, status: "REQUIRES_REVIEW",
  payheroReference: "SBP-1", providerReference: "provider-1", providerReceipt: "receipt-1",
  paidAt: "2026-09-27T09:00:00.000Z", providerPhone: "254712345678",
  booking: {
    id: "booking-1", status: "DISPUTED", currency: "KES", product: { name: "Live performance" },
    store: { name: "Studio" }, buyer: { name: "Buyer", email: "buyer@example.test" },
    seller: { name: "Seller", email: "seller@example.test" }, payments: [],
  },
};

describe("admin service payment review console", () => {
  it("records a noted decision to credit a verified installment", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({ ok: true, json: async () => ({ payments: [payment], total: 1 }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ success: true }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ payments: [], total: 0 }) });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<ServiceBookingPaymentReviewsPage/>);

    await screen.findByText("provider-1");
    fireEvent.change(screen.getByLabelText("Decision"), { target: { value: "CREDIT_SELLER" } });
    fireEvent.change(screen.getByLabelText("Admin note"), { target: { value: "Provider receipt verified" } });
    fireEvent.click(screen.getByRole("button", { name: "Resolve review" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/admin/service-booking-payments", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ paymentId: "payment-1", action: "CREDIT_SELLER", note: "Provider receipt verified", refundReference: "" }),
    })));
    await screen.findByText("No payments need review");
  });

  it("blocks seller credit when another attempt for the installment is active", async () => {
    const conflictPayment = { ...payment, booking: { ...payment.booking, payments: [{ id: "payment-2", type: "DEPOSIT", status: "COMPLETED" }] } };
    vi.spyOn(globalThis, "fetch").mockResolvedValue({ ok: true, json: async () => ({ payments: [conflictPayment], total: 1 }) });
    render(<ServiceBookingPaymentReviewsPage/>);

    await screen.findByText(/Another deposit attempt is also completed/);
    expect(screen.getByRole("option", { name: "Credit verified payment to seller" }).disabled).toBe(true);
  });
});