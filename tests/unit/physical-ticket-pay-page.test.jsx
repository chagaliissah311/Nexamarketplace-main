import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
import PhysicalTicketPayPage from "@/components/PhysicalTicketPayPage";

afterEach(() => {
  vi.useRealTimers();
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

  it("shows a retry prompt after a failed payment returns the ticket to unpaid", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ attemptId: "attempt-1" }), {
        status: 202,
        headers: { "Content-Type": "application/json" },
      }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: "UNPAID" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ attemptId: "attempt-2" }), {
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

    const phoneInput = screen.getByLabelText("M-Pesa phone number");
    fireEvent.change(phoneInput, { target: { value: "0709099876" } });
    await act(async () => {
      fireEvent.submit(phoneInput.closest("form"));
      await Promise.resolve();
    });
    expect(screen.getByText("Payment request sent. Check your phone to approve it.")).toBeTruthy();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3_000);
    });

    expect(screen.getByRole("alert").textContent)
      .toContain("Payment was not completed or confirmed");
    expect(screen.getByRole("button", { name: "Retry M-Pesa payment prompt" })).toBeTruthy();
    expect(phoneInput.value).toBe("0709099876");

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Retry M-Pesa payment prompt" }));
      await Promise.resolve();
    });
    expect(fetchMock).toHaveBeenNthCalledWith(3, "/api/physical-tickets/public/pay", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ shortCode: "CGT-ABCD-EFGH", phone: "0709099876" }),
    }));
  });
});
