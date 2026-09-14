import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import TicketDownloadButton from "@/components/TicketDownloadButton";

afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

it("shows preparation, prevents repeat clicks, and stops polling after six checks", async () => {
  vi.useFakeTimers();
  const fetch = vi.fn().mockResolvedValue({ status: 202, json: async () => ({ status: "preparing" }) });
  vi.stubGlobal("fetch", fetch);
  render(<TicketDownloadButton ticketCode="CODE" />);
  await act(async () => { fireEvent.click(screen.getByRole("button")); });
  expect(screen.getByRole("status").textContent).toContain("being prepared");
  expect(screen.getByRole("button").disabled).toBe(true);
  await act(async () => { await vi.advanceTimersByTimeAsync(60000); });
  expect(fetch).toHaveBeenCalledTimes(6);
  expect(screen.getByRole("button").disabled).toBe(false);
  expect(screen.getByRole("status").textContent).toContain("try again shortly");
});

it("shows service failures and allows a manual retry", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ status: 503, ok: false, json: async () => ({ error: "Temporarily unavailable" }) }));
  render(<TicketDownloadButton ticketCode="CODE" />);
  await act(async () => { fireEvent.click(screen.getByRole("button")); });
  expect(screen.getByRole("status").textContent).toBe("Temporarily unavailable");
  expect(screen.getByRole("button").disabled).toBe(false);
});
