import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("next/image", () => ({ default: ({ alt }) => <span role="img" aria-label={alt} /> }));

import GuestTicketsPage from "@/app/guest/tickets/page";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("refreshes guest tickets after payment confirmation and async fulfillment", async () => {
  vi.useFakeTimers();
  const pending = {
    buyerName: "Guest Buyer",
    expiresAt: new Date("2027-01-01T00:00:00.000Z"),
    orders: [{ isPaid: true, status: "CONFIRMED", tickets: [] }],
  };
  const fulfilled = {
    ...pending,
    orders: [{
      ...pending.orders[0],
      tickets: [{
        ticketCode: "TICKET-123",
        status: "USED",
        attendeeName: "Guest Buyer",
        event: { title: "Test Event", startsAt: null, venue: "Nairobi" },
        tier: { name: "Regular" },
      }],
    }],
  };
  const fetchMock = vi.fn()
    .mockResolvedValueOnce({ ok: true, json: async () => pending })
    .mockResolvedValueOnce({ ok: true, json: async () => fulfilled });
  vi.stubGlobal("fetch", fetchMock);

  render(<GuestTicketsPage />);
  await act(async () => { await Promise.resolve(); await Promise.resolve(); });

  expect(screen.getByText(/Payment is confirmed\. Your tickets are being prepared/)).toBeTruthy();

  await act(async () => { await vi.advanceTimersByTimeAsync(3000); });

  expect(screen.getByText("TICKET-123")).toBeTruthy();
  expect(screen.getByText("Already used")).toBeTruthy();
  expect(fetchMock).toHaveBeenCalledTimes(2);
});
