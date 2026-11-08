import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import EventCheckoutPage from "@/app/(public)/events/[slug]/checkout/page.jsx";

vi.mock("next/navigation", () => ({
  useParams: () => ({ slug: "test-event" }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(window.location.search),
}));
vi.mock("@clerk/nextjs", () => ({ useUser: () => ({ isSignedIn: false }) }));

globalThis.React = React;

const event = {
  id: "event-1",
  slug: "test-event",
  title: "Test event",
  productId: "product-1",
  startsAt: "2027-01-01T18:00:00.000Z",
  ticketTiers: [{ id: "tier-1", name: "General", price: 200, capacity: 20, soldCount: 0, isActive: true }],
};

describe("event checkout attendee form navigation", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/events/test-event/checkout");
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ event }),
    });
    HTMLElement.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("scrolls to attendee details after a ticket is selected", async () => {
    render(<EventCheckoutPage />);

    fireEvent.click(await screen.findByRole("button", { name: /General, KES 200/ }));

    await waitFor(() => {
      expect(HTMLElement.prototype.scrollIntoView).toHaveBeenCalledWith({
        behavior: "smooth",
        block: "center",
      });
    });
    expect(HTMLElement.prototype.scrollIntoView.mock.contexts).toContain(
      screen.getByRole("heading", { name: "2. Attendee information" }).parentElement,
    );
    expect(screen.getByRole("textbox", { name: "Full name" })).toBeTruthy();
  });

  it("scrolls to attendee details when checkout opens with an explicit ticket selection", async () => {
    window.history.replaceState(null, "", "/events/test-event/checkout?tier=tier-1");

    render(<EventCheckoutPage />);

    expect(await screen.findByRole("textbox", { name: "Full name" })).toBeTruthy();
    await waitFor(() => {
      expect(HTMLElement.prototype.scrollIntoView).toHaveBeenCalledWith({
        behavior: "smooth",
        block: "center",
      });
    });
    expect(HTMLElement.prototype.scrollIntoView.mock.contexts).toContain(
      screen.getByRole("heading", { name: "2. Attendee information" }).parentElement,
    );
  });
});
