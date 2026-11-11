import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ServiceBookingsPage from "@/app/services/bookings/page.jsx";

vi.mock("next/link", () => ({ default: ({ children, href }) => <a href={href}>{children}</a> }));
vi.mock("react-hot-toast", () => ({ default: { success: vi.fn(), error: vi.fn() } }));
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });
function showBooking(status, payments = [], viewerRole = "BUYER") {
  vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
    if (url === "/api/payment-providers") return { ok: true, json: async () => ({ providers: ["PAYHERO"] }) };
    return { ok: true, json: async () => ({ bookings: [{ id: "booking-1", status, viewerRole, quotedAmount: 10000, depositAmount: 5000, product: { name: "DJ service" }, payments }] }) };
  });
  render(<ServiceBookingsPage />);
}
describe("buyer installment journey", () => {
  it("displays the deposit and the remaining amount before payment", async () => {
    showBooking("DEPOSIT_PENDING");
    await screen.findByText("DJ service");
    fireEvent.click(await screen.findByRole("button", { name: "PayHero STK" }));
    expect(screen.getByText(/KES 101 is split into KES 51 and KES 50/)).toBeTruthy();
    expect(screen.getByText("Deposit")).toBeTruthy();
    expect(screen.getByText("Upon delivery")).toBeTruthy();
    expect(screen.getAllByText("KES 5,000").length).toBe(2);
    expect(screen.getByRole("button", { name: "Pay deposit with PayHero STK" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Pay balance with PayHero STK" })).toBeNull();
  });
  it("asks for approval before offering the balance payment", async () => {
    showBooking("DELIVERED");
    fireEvent.click(await screen.findByRole("button", { name: "Approve completed work" }));
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalledWith("/api/services/bookings", expect.objectContaining({ method: "PATCH", body: JSON.stringify({ bookingId: "booking-1", status: "BALANCE_PENDING" }) })));
    expect(screen.queryByRole("button", { name: "Pay balance with PayHero STK" })).toBeNull();
  });
  it("shows the remaining balance only after approval", async () => {
    showBooking("BALANCE_PENDING");
    fireEvent.click(await screen.findByRole("button", { name: "PayHero STK" }));
    expect(await screen.findByRole("button", { name: "Pay balance with PayHero STK" })).toBeTruthy();
  });
  it("shows and sends PayHero as the enabled booking payment provider", async () => {
    showBooking("DEPOSIT_PENDING");
    fireEvent.click(await screen.findByRole("button", { name: "PayHero STK" }));
    expect(screen.getByLabelText("Payment method")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Phone number for payment prompt"), { target: { value: "254712345678" } });
    fireEvent.click(await screen.findByRole("button", { name: "Pay deposit with PayHero STK" }));

    await waitFor(() => {
      const paymentCall = globalThis.fetch.mock.calls.find(([url]) => url === "/api/services/bookings/booking-1/payment");
      expect(paymentCall).toBeTruthy();
      expect(JSON.parse(paymentCall[1].body)).toMatchObject({ type: "DEPOSIT", provider: "PAYHERO", phone: "254712345678" });
    });
  });
  it("offers status checking instead of a second payment prompt", async () => {
    showBooking("DEPOSIT_PENDING", [{ id: "payment-1", type: "DEPOSIT", status: "PROCESSING" }]);
    fireEvent.click(await screen.findByRole("button", { name: "Check payment status" }));
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalledWith("/api/services/bookings/booking-1/payment", expect.objectContaining({ body: JSON.stringify({ action: "refresh" }) })));
    expect(screen.queryByRole("button", { name: "Pay 50% deposit" })).toBeNull();
  });
  it("never exposes buyer approval to the seller", async () => {
    showBooking("DELIVERED", [], "SELLER");
    await screen.findByText("DJ service");
    expect(screen.queryByRole("button", { name: "Approve completed work" })).toBeNull();
  });
  it("refreshes a pending balance automatically and displays the receipt without another charge", async () => {
    vi.useFakeTimers();
    const booking = { id: "booking-1", status: "BALANCE_PENDING", viewerRole: "BUYER", quotedAmount: 100, depositAmount: 50, product: { name: "DJ service" }, payments: [{ id: "balance-1", type: "BALANCE", status: "PROCESSING" }] };
    let bookingFetchCount = 0;
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
      if (url === "/api/payment-providers") return { ok: true, json: async () => ({ providers: ["PAYHERO"] }) };
      if (url.endsWith("/payment")) return { ok: true, json: async () => ({ results: [{ settled: true }] }) };
      bookingFetchCount += 1;
      if (bookingFetchCount === 1) return { ok: true, json: async () => ({ bookings: [booking] }) };
      const completedBooking = { ...booking, status: "COMPLETED", payments: [{ ...booking.payments[0], status: "COMPLETED", providerReceipt: "UIR1234567" }] };
      return { ok: true, json: async () => ({ bookings: [completedBooking] }) };
    });
    await act(async () => { render(<ServiceBookingsPage />); });
    await act(async () => { await vi.advanceTimersByTimeAsync(20_000); });
    expect(fetchMock).toHaveBeenCalledWith("/api/services/bookings/booking-1/payment", expect.objectContaining({ body: JSON.stringify({ action: "refresh" }) }));
    expect(screen.getByText("Receipt: UIR1234567")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Pay balance with PayHero STK" })).toBeNull();
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });
});
