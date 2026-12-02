import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import TicketDownloadButton from "@/components/TicketDownloadButton";

afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

it("downloads the authenticated PDF directly", async () => {
  const fetch = vi.fn().mockResolvedValue({ ok: true, blob: async () => new Blob(["pdf"]) });
  vi.stubGlobal("fetch", fetch);
  vi.stubGlobal("URL", { ...URL, createObjectURL: vi.fn(() => "blob:ticket"), revokeObjectURL: vi.fn() });
  render(<TicketDownloadButton ticketCode="CODE" />);
  await act(async () => { fireEvent.click(screen.getByRole("button")); });
  expect(fetch).toHaveBeenCalledWith("/api/tickets/CODE?format=pdf", expect.objectContaining({ cache: "no-store" }));
  expect(screen.getByRole("button").disabled).toBe(false);
  expect(screen.queryByRole("status")).toBeNull();
});

it("shows service failures and allows a manual retry", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ status: 503, ok: false, json: async () => ({ error: "Temporarily unavailable" }) }));
  render(<TicketDownloadButton ticketCode="CODE" />);
  await act(async () => { fireEvent.click(screen.getByRole("button")); });
  expect(screen.getByRole("status").textContent).toBe("Temporarily unavailable");
  expect(screen.getByRole("button").disabled).toBe(false);
});
