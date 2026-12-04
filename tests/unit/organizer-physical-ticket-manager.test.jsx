import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import OrganizerPhysicalTicketManager from "@/components/OrganizerPhysicalTicketManager.jsx";

const eventWithTickets = (tickets) => [{
  id: "event-1",
  title: "Test event",
  ticketTiers: [{ id: "tier-1", name: "Regular" }],
  tickets,
}];

const payFirstTicket = (overrides = {}) => ({
  id: "ticket-1",
  ticketCode: "LEGACY-CODE",
  shortCode: "CGT-ABCD-EFGH",
  tierId: "tier-1",
  physicalBatchId: "batch-1",
  status: "ACTIVE",
  paymentStatus: "UNPAID",
  voidedAt: null,
  physicalBatch: {
    tierPriceKes: "300.00",
    batchNumber: 3,
    voidedAt: null,
  },
  _count: { physicalPaymentAttempts: 0 },
  ...overrides,
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("OrganizerPhysicalTicketManager", () => {
  it("keeps a legacy physical ticket labeled as legacy", () => {
    render(<OrganizerPhysicalTicketManager events={eventWithTickets([{
      id: "legacy-ticket",
      ticketCode: "LEGACY-CODE",
      physicalBatchId: "legacy-batch",
      tierId: "tier-1",
      status: "ACTIVE",
    }])} />);

    fireEvent.click(screen.getByText("Test event", { selector: "summary" }));

    expect(screen.getByText("LEGACY")).toBeTruthy();
    expect(screen.getByRole("button", { name: /delete/i }).disabled).toBe(false);
  });

  it("does not offer deletion or cash payment for a ticket with an attempt", () => {
    render(<OrganizerPhysicalTicketManager events={eventWithTickets([
      payFirstTicket({ _count: { physicalPaymentAttempts: 1 } }),
    ])} />);

    fireEvent.click(screen.getByText("Test event", { selector: "summary" }));

    expect(screen.queryByRole("button", { name: /cash paid/i })).toBeNull();
    expect(screen.getByRole("button", { name: /delete/i }).disabled).toBe(true);
    expect(screen.getByRole("button", { name: /^void$/i }).disabled).toBe(false);
  });

  it("does not offer deletion for a paid ticket", () => {
    render(<OrganizerPhysicalTicketManager events={eventWithTickets([
      payFirstTicket({ paymentStatus: "PAID" }),
    ])} />);

    fireEvent.click(screen.getByText("Test event", { selector: "summary" }));

    expect(screen.queryByRole("button", { name: /cash paid/i })).toBeNull();
    expect(screen.getByRole("button", { name: /delete/i }).disabled).toBe(true);
    expect(screen.getByRole("button", { name: /^void$/i }).disabled).toBe(false);
  });

  it("submits a cash-paid action for an eligible unpaid ticket", async () => {
    const fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ shortCode: "CGT-ABCD-EFGH" }),
    });
    vi.stubGlobal("fetch", fetch);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<OrganizerPhysicalTicketManager events={eventWithTickets([payFirstTicket()])} />);

    fireEvent.click(screen.getByText("Test event", { selector: "summary" }));
    fireEvent.click(screen.getByRole("button", { name: /cash paid/i }));

    await waitFor(() => expect(fetch).toHaveBeenCalledWith(
      "/api/organizer/physical-tickets/actions",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ action: "cash-paid", ticketId: "ticket-1" }),
      }),
    ));
  });

  it("rechecks payment for a pending pay-first ticket", async () => {
    const fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ handled: true, settled: true, status: "SUCCESS" }),
    });
    const onChanged = vi.fn();
    vi.stubGlobal("fetch", fetch);
    render(<OrganizerPhysicalTicketManager
      events={eventWithTickets([payFirstTicket({ paymentStatus: "PENDING", _count: { physicalPaymentAttempts: 1 } })])}
      onChanged={onChanged}
    />);

    fireEvent.click(screen.getByText("Test event", { selector: "summary" }));
    fireEvent.click(screen.getByRole("button", { name: /re-check payment/i }));

    await waitFor(() => expect(fetch).toHaveBeenCalledWith(
      "/api/organizer/physical-tickets/actions",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ action: "recheck-payment", ticketId: "ticket-1" }),
      }),
    ));
    expect(await screen.findByText("Payment confirmed for CGT-ABCD-EFGH.")).toBeTruthy();
    expect(onChanged).toHaveBeenCalledOnce();
  });

  it("refreshes organizer ticket data while pay-first tickets are pending", async () => {
    vi.useFakeTimers();
    const onChanged = vi.fn();
    render(<OrganizerPhysicalTicketManager
      events={eventWithTickets([payFirstTicket({ paymentStatus: "PENDING" })])}
      onChanged={onChanged}
    />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000);
    });

    expect(onChanged).toHaveBeenCalledOnce();
  });
});
