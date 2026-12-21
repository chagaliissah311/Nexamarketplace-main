import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import EventTicketSelector from "@/components/EventTicketSelector";
import { ticketAvailability } from "@/lib/ticketAvailability";
import { admissionTiers, isAuditionOnly } from "@/lib/eventTicketing";
import { buildEventCheckoutQuery, buildEventCheckoutUrl, readEventCheckoutSelection } from "@/lib/eventPurchase";

afterEach(cleanup);
const auditionTier = { id: "audition", name: "Audition registration", price: 0, capacity: 50, soldCount: 0 };

it("does not present audition registration as a priced ticket", () => {
  const event = { audition: { id: "a" }, ticketTiers: [auditionTier] };
  const { container } = render(<EventTicketSelector event={event} onSelect={vi.fn()} />);
  expect(container.textContent).toBe("");
  expect(isAuditionOnly(event)).toBe(true);
  expect(isAuditionOnly({ ticketTiers: [auditionTier] })).toBe(true);
});

it("keeps admission pricing for events that also host auditions", () => {
  const event = { audition: { id: "a" }, ticketTiers: [auditionTier, { id: "regular", name: "Regular", price: 300 }] };
  expect(isAuditionOnly(event)).toBe(false);
  expect(admissionTiers(event).map((tier) => tier.id)).toEqual(["regular"]);
  render(<EventTicketSelector event={event} onSelect={vi.fn()} />);
  expect(screen.queryByText("Audition registration")).toBeNull();
  expect(screen.getByRole("button", { name: /Regular, KES 300/ })).toBeTruthy();
});
const tiers = [
  { id: "student", name: "Student", price: 200, capacity: 50, soldCount: 13, benefits: ["Event entry"] },
  { id: "vip", name: "VIP", price: 1000, capacity: 20, soldCount: 20 },
];

it("does not preselect a ticket and reports explicit ticket selections", () => {
  const onSelect = vi.fn();
  const onContinue = vi.fn();
  const event = { title: "Campus talent", ticketTiers: tiers };
  const { rerender } = render(<EventTicketSelector event={event} onSelect={onSelect} onContinue={onContinue} />);
  const student = screen.getByRole("button", { name: "Student, KES 200, 37 tickets available" });
  const soldOut = screen.getByRole("button", { name: "VIP, KES 1,000, Sold out" });
  expect(student.getAttribute("aria-pressed")).toBe("false");
  expect(soldOut.getAttribute("aria-pressed")).toBe("false");
  fireEvent.click(soldOut);
  expect(onSelect).not.toHaveBeenCalled();
  fireEvent.click(student);
  expect(onSelect).toHaveBeenCalledWith("student");
  rerender(<EventTicketSelector event={event} selectedId="student" onSelect={onSelect} onContinue={onContinue} />);
  const selectedStudent = screen.getByRole("button", { name: "Student, KES 200, 37 tickets available" });
  expect(selectedStudent.getAttribute("aria-pressed")).toBe("true");
  expect(soldOut.disabled).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: /Continue with Student/ }));
  expect(onContinue).toHaveBeenCalledWith("student");
});

it("builds checkout navigation only with the explicitly selected ticket and preserves campaign context", () => {
  expect(buildEventCheckoutUrl({
    slug: "campus-talent",
    ticketTierId: "vip",
    search: "?ref=ambassador&utm_source=tiktok",
  })).toBe("/events/campus-talent/checkout?ref=ambassador&utm_source=tiktok&tier=vip");
  expect(() => buildEventCheckoutUrl({ slug: "campus-talent" })).toThrow(/selected ticket tier/);
});

it("restores the selected tier and quantity from checkout URL state without choosing a tier", () => {
  expect(readEventCheckoutSelection("?utm_source=tiktok")).toEqual({ tierId: "", quantity: 1 });
  expect(readEventCheckoutSelection("?tier=vip&quantity=3")).toEqual({ tierId: "vip", quantity: 3 });
  expect(readEventCheckoutSelection("?tier=vip&quantity=not-a-number")).toEqual({ tierId: "vip", quantity: 0 });
  expect(buildEventCheckoutQuery("?utm_source=tiktok&tier=student", { tierId: "vip", quantity: 2 }))
    .toBe("?utm_source=tiktok&tier=vip&quantity=2");
});

it("handles no ticket tiers without inventing tickets", () => {
  render(<EventTicketSelector event={{ title: "New event" }} onSelect={vi.fn()} onContinue={vi.fn()} />);
  expect(screen.getByText(/Tickets have not been released/)).toBeTruthy();
  expect(screen.getByRole("button", { name: /Continue/ }).disabled).toBe(true);
});

it("enforces sale windows, activity, and bounded capacity", () => {
  const now = Date.parse("2026-09-20T12:00:00Z");
  expect(ticketAvailability({ saleStartsAt: "2026-09-21" }, now).label).toBe("Coming soon");
  expect(ticketAvailability({ saleEndsAt: "2026-09-20" }, now).label).toBe("Sales ended");
  expect(ticketAvailability({ isActive: false }, now).available).toBe(false);
  expect(ticketAvailability({ capacity: 5, soldCount: 7 }, now)).toMatchObject({ remaining: 0, filled: 100, available: false });
  expect(ticketAvailability({ isGroupBundle: true, capacity: 24, soldCount: 20 }, now)).toMatchObject({ remaining: 4, available: false, label: "Not enough passes for a bundle" });
  expect(ticketAvailability({ isGroupBundle: true, capacity: 25, soldCount: 20 }, now)).toMatchObject({ remaining: 5, available: true });
  expect(ticketAvailability({ capacity: null }, now)).toMatchObject({ remaining: null, filled: null, available: true });
});
