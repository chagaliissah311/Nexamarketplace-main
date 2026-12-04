import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
import PhysicalTicketPayPage from "@/components/PhysicalTicketPayPage";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("PhysicalTicketPayPage", () => {
  it("renders the event's stored venue exactly", () => {
    const storedVenue = "Forestry Grounds, University of Eldoret Main Campus";
    render(<PhysicalTicketPayPage ticket={{
      shortCode: "CGT-ABCD-EFGH",
      paymentStatus: "UNPAID",
      isVoided: false,
      amountKes: 200,
      tierName: "Student",
      event: {
        title: "Campus Got Talent",
        venue: storedVenue,
        startsAt: "2026-12-03T16:00:00.000Z",
      },
    }} />);

    expect(screen.getByText(storedVenue).textContent).toBe(storedVenue);
  });

  it("submits only the short code and phone, then shows a pending confirmation", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ attemptId: "attempt-1" }), {
      status: 202,
      headers: { "Content-Type": "application/json" },
    }));
    vi.stubGlobal("fetch", fetchMock);
    render(<PhysicalTicketPayPage ticket={{
      shortCode: "CGT-ABCD-EFGH",
      paymentStatus: "UNPAID",
      isVoided: false,
      amountKes: 200,
      tierName: "Student",
      event: { title: "Campus Got Talent", venue: "Venue", startsAt: "2026-12-03T16:00:00.000Z" },
    }} />);

    fireEvent.change(screen.getByLabelText("M-Pesa phone number"), { target: { value: "0709099876" } });
    fireEvent.submit(screen.getByLabelText("M-Pesa phone number").closest("form"));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    expect(fetchMock).toHaveBeenCalledWith("/api/physical-tickets/public/pay", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ shortCode: "CGT-ABCD-EFGH", phone: "0709099876" }),
    }));
    expect((await screen.findByText("Payment request sent. Check your phone to approve it.")).textContent)
      .toBe("Payment request sent. Check your phone to approve it.");
  });
});
