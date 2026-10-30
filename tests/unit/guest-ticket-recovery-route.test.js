import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  checkRateLimit: vi.fn(),
  recover: vi.fn(),
  error: vi.fn(),
}));

vi.mock("@/lib/redisRateLimiter", () => ({ checkRateLimit: mocks.checkRateLimit }));
vi.mock("@/lib/logger", () => ({ default: { child: () => ({ error: mocks.error }) } }));
vi.mock("@/modules/orders", () => ({ recoverGuestTicketAccess: mocks.recover }));

import { POST } from "@/app/api/guest/tickets/recover/route.js";

function request(email) {
  return new Request("https://nexa.example/api/guest/tickets/recover", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.10" },
    body: JSON.stringify({ email }),
  });
}

describe("guest ticket recovery route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.checkRateLimit.mockResolvedValue({ allowed: true });
    mocks.recover.mockResolvedValue({ sentCount: 1 });
  });

  it("uses a generic response regardless of whether an email matched", async () => {
    const sent = await POST(request("guest@example.com"));
    mocks.recover.mockResolvedValue({ sentCount: 0 });
    const notFound = await POST(request("nobody@example.com"));

    expect(await sent.json()).toEqual(await notFound.json());
    expect(sent.status).toBe(200);
    expect(notFound.status).toBe(200);
    expect(mocks.recover).toHaveBeenNthCalledWith(1, "guest@example.com", "https://nexa.example");
  });

  it("rejects malformed email addresses before sending a recovery request", async () => {
    const response = await POST(request("not-an-email"));

    expect(response.status).toBe(400);
    expect(mocks.recover).not.toHaveBeenCalled();
  });

  it("applies rate limits to both IP and normalized email", async () => {
    const response = await POST(request(" Guest@Example.com "));

    expect(response.status).toBe(200);
    expect(mocks.checkRateLimit).toHaveBeenNthCalledWith(
      1,
      "guest-ticket-recovery:ip:203.0.113.10",
      5,
      3_600_000,
      { failClosed: true },
    );
    expect(mocks.checkRateLimit).toHaveBeenNthCalledWith(
      2,
      expect.stringMatching(/^guest-ticket-recovery:email:[a-f0-9]{24}$/),
      3,
      3_600_000,
      { failClosed: true },
    );
  });

  it("returns an explicit service error when email sending is unavailable", async () => {
    mocks.recover.mockRejectedValue(new Error("GUEST_TICKET_ACCESS_EMAIL_UNAVAILABLE"));

    const response = await POST(request("guest@example.com"));
    const payload = await response.json();

    expect(response.status).toBe(503);
    expect(payload.error).toContain("email is temporarily unavailable");
    expect(mocks.error).toHaveBeenCalledOnce();
  });
});
