import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ default: { $transaction: vi.fn() } }));
vi.mock("@/modules/entertainment", () => ({ createOrganizerEvent: vi.fn(), deleteOrganizerEvent: vi.fn() }));

import prisma from "@/lib/prisma";
import { applyToAudition } from "@/modules/auditions/auditions.service";

afterEach(() => vi.useRealTimers());

describe("audition application window", () => {
  it.each([
    ["2026-09-16T15:00:00Z", null, "APPLICATIONS_NOT_OPEN"],
    [null, "2026-09-16T13:00:00Z", "APPLICATIONS_CLOSED"],
    ["2026-09-16T13:00:00Z", "2026-09-16T15:00:00Z", null],
    [null, null, null],
  ])("checks the saved window %s to %s", async (open, close, error) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-16T14:00:00Z"));
    const create = vi.fn().mockResolvedValue({ id: "application" });
    prisma.$transaction.mockImplementation((fn) => fn({
      auditionSlot: {
        findUnique: vi.fn().mockResolvedValue({ id: "slot", status: "OPEN", capacity: 5, audition: {
          id: "audition", eventId: "event", status: "OPEN", applicationOpenAt: open && new Date(open), applicationCloseAt: close && new Date(close),
        } }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      auditionApplication: { findFirst: vi.fn().mockResolvedValue(null), create },
    }));
    const result = applyToAudition({ slotId: "slot", applicantName: "Performer", applicantEmail: "performer@example.com" });
    if (error) {
      await expect(result).rejects.toThrow(error);
      expect(create).not.toHaveBeenCalled();
    } else {
      await expect(result).resolves.toEqual({ id: "application" });
    }
  });
});
