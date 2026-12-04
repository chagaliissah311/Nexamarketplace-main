import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  checkRateLimit: vi.fn(),
  initiate: vi.fn(),
  storeCallback: vi.fn(),
  verifyAttempt: vi.fn(),
  after: vi.fn(),
  send: vi.fn(),
  requireAdmin: vi.fn(),
}));

vi.mock("@/lib/redisRateLimiter", () => ({ checkRateLimit: mocks.checkRateLimit }));
vi.mock("@/lib/logger", () => ({ default: { child: () => ({ warn: vi.fn(), error: vi.fn() }) } }));
vi.mock("@/inngest/client", () => ({ inngest: { send: mocks.send } }));
vi.mock("@/modules/ticketing", () => ({
  initiatePhysicalTicketPayment: mocks.initiate,
  storePhysicalTicketCallback: mocks.storeCallback,
  verifyPhysicalTicketPaymentAttempt: mocks.verifyAttempt,
}));
vi.mock("@/lib/adminAuth", () => ({ requireAdmin: mocks.requireAdmin }));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal()),
  after: mocks.after,
}));
import { POST as initiatePost } from "@/app/api/physical-tickets/public/pay/route.js";
import { POST as callbackPost } from "@/app/api/physical-tickets/payhero/callback/route.js";
import { POST as adminRecheckPost } from "@/app/api/admin/physical-tickets/recheck/route.js";

const jsonRequest = (url, body, headers = {}) => new Request(url, {
  method: "POST",
  headers: { "Content-Type": "application/json", ...headers },
  body: JSON.stringify(body),
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("PHYSICAL_TICKETS_ENABLED", "true");
  mocks.checkRateLimit.mockResolvedValue({ allowed: true });
  mocks.initiate.mockResolvedValue({ attemptId: "attempt-1", status: "PENDING" });
  mocks.storeCallback.mockResolvedValue({ handled: true, attemptId: "attempt-1" });
  mocks.send.mockResolvedValue({});
  mocks.after.mockReset();
  mocks.verifyAttempt.mockResolvedValue({ handled: true, settled: false, status: "PENDING" });
  mocks.requireAdmin.mockResolvedValue({ authorized: true, userId: "admin-1" });
});

afterEach(() => vi.unstubAllEnvs());

describe("public physical ticket pay route", () => {
  it("is unavailable while the feature flag is off", async () => {
    vi.stubEnv("PHYSICAL_TICKETS_ENABLED", "false");
    const response = await initiatePost(jsonRequest("https://example.test/api/physical-tickets/public/pay", {}));
    expect(response.status).toBe(404);
    expect(mocks.initiate).not.toHaveBeenCalled();
  });

  it("validates the code format and phone before starting payment", async () => {
    const response = await initiatePost(jsonRequest("https://example.test/api/physical-tickets/public/pay", {
      shortCode: "invalid",
      phone: "0709099876",
    }));
    expect(response.status).toBe(400);
    expect(mocks.initiate).not.toHaveBeenCalled();
  });

  it("applies per-ticket and per-IP limits and never returns phone data", async () => {
    vi.stubEnv("PAYHERO_CALLBACK_URL", "https://orders.example/api/payhero/callback");
    const response = await initiatePost(jsonRequest(
      "https://example.test/api/physical-tickets/public/pay",
      { shortCode: "cgt-abcd-efgh", phone: "0709099876" },
      { "x-forwarded-for": "192.0.2.1, 10.0.0.1" },
    ));
    expect(response.status).toBe(202);
    expect(mocks.checkRateLimit).toHaveBeenNthCalledWith(1, "physical-ticket-pay:CGT-ABCD-EFGH", 3, 600000, { failClosed: true });
    expect(mocks.checkRateLimit).toHaveBeenNthCalledWith(2, "physical-ticket-pay-ip:192.0.2.1", 20, 600000, { failClosed: true });
    expect(mocks.initiate).toHaveBeenCalledWith(expect.objectContaining({
      shortCode: "CGT-ABCD-EFGH",
      callbackUrl: "https://example.test/api/physical-tickets/payhero/callback",
    }));
    expect(await response.text()).not.toContain("0709099876");
  });

  it("fails closed when the rate limiter is unavailable", async () => {
    mocks.checkRateLimit.mockResolvedValueOnce({ allowed: false, status: 503 });
    const response = await initiatePost(jsonRequest("https://example.test/api/physical-tickets/public/pay", {
      shortCode: "CGT-ABCD-EFGH",
      phone: "0709099876",
    }));
    expect(response.status).toBe(503);
    expect(mocks.initiate).not.toHaveBeenCalled();
  });
});

describe("PayHero callback route", () => {
  it("returns 404 while the feature is disabled", async () => {
    vi.stubEnv("PHYSICAL_TICKETS_ENABLED", "false");
    const response = await callbackPost(jsonRequest("https://example.test/api/physical-tickets/payhero/callback", {}));
    expect(response.status).toBe(404);
  });

  it("stores callback data, queues Inngest, and schedules post-response verification", async () => {
    const payload = { response: { ExternalReference: "attempt-1" } };
    const response = await callbackPost(jsonRequest("https://example.test/api/physical-tickets/payhero/callback", payload));
    expect(response.status).toBe(200);
    expect(mocks.storeCallback).toHaveBeenCalledWith(payload);
    expect(mocks.send).toHaveBeenCalledWith({
      name: "physical-ticket/payment.verify",
      data: { attemptId: "attempt-1" },
    });
    expect(mocks.verifyAttempt).not.toHaveBeenCalled();
    expect(mocks.after).toHaveBeenCalledOnce();
    await mocks.after.mock.calls[0][0]();
    expect(mocks.verifyAttempt).toHaveBeenCalledWith("attempt-1");
  });

  it("returns 200 for unknown references and does not enqueue work", async () => {
    mocks.storeCallback.mockResolvedValueOnce({ handled: false, reason: "UNKNOWN_REFERENCE" });
    const response = await callbackPost(jsonRequest("https://example.test/api/physical-tickets/payhero/callback", {}));
    expect(response.status).toBe(200);
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it("acknowledges oversized callback bodies without parsing or storing them", async () => {
    const request = new Request("https://example.test/api/physical-tickets/payhero/callback", {
      method: "POST",
      body: "x".repeat(64 * 1024 + 1),
    });
    const response = await callbackPost(request);
    expect(response.status).toBe(200);
    expect(mocks.storeCallback).not.toHaveBeenCalled();
  });
});

describe("admin physical ticket payment recheck route", () => {
  it("requires the feature flag and an administrator", async () => {
    vi.stubEnv("PHYSICAL_TICKETS_ENABLED", "false");
    expect((await adminRecheckPost(jsonRequest("https://example.test/api/admin/physical-tickets/recheck", {}))).status).toBe(404);
    vi.stubEnv("PHYSICAL_TICKETS_ENABLED", "true");
    mocks.requireAdmin.mockResolvedValueOnce({ authorized: false, userId: "user-1", reason: "Forbidden" });
    expect((await adminRecheckPost(jsonRequest("https://example.test/api/admin/physical-tickets/recheck", {}))).status).toBe(403);
  });

  it("rechecks only the explicitly supplied attempt", async () => {
    const response = await adminRecheckPost(jsonRequest(
      "https://example.test/api/admin/physical-tickets/recheck",
      { attemptId: "attempt-1" },
    ));
    expect(response.status).toBe(200);
    expect(mocks.verifyAttempt).toHaveBeenCalledWith("attempt-1");
  });
});
