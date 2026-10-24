import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  checkRateLimit: vi.fn(),
  createWithdrawal: vi.fn(),
  findUserWithdrawals: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth }));
vi.mock("@/lib/redisRateLimiter", () => ({ checkRateLimit: mocks.checkRateLimit }));
vi.mock("@/modules/payouts/index.js", () => ({
  createWithdrawal: mocks.createWithdrawal,
  findUserWithdrawals: mocks.findUserWithdrawals,
  normalizePayoutPhone: (phone) => String(phone || "").replace(/[\s-]/g, ""),
}));
vi.mock("@/lib/logger", () => ({ default: { child: () => ({ info: vi.fn(), error: vi.fn() }) } }));
vi.mock("@/lib/sanitize", () => ({ sanitizeErrorMessage: () => "Internal Server Error" }));

let POST;

function request(body) {
  return new Request("https://example.test/api/withdrawals", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(async () => {
  vi.resetModules();
  ({ POST } = await import("@/app/api/withdrawals/route.js"));
  vi.clearAllMocks();
  mocks.auth.mockResolvedValue({ userId: "vendor-1" });
  mocks.checkRateLimit.mockResolvedValue({ allowed: true, resetAt: Date.now() + 60000 });
  mocks.createWithdrawal.mockResolvedValue({ id: "withdrawal-1" });
});

afterEach(() => vi.unstubAllEnvs());

describe("vendor withdrawal requests", () => {
  it("creates a withdrawal with a normalized Kenyan phone number", async () => {
    const response = await POST(request({ amount: 100, phoneNumber: "254 712-345678" }));

    expect(response.status).toBe(201);
    expect(mocks.createWithdrawal).toHaveBeenCalledWith("vendor-1", 100, "254 712-345678", undefined);
  });

  it("returns insufficient balance as a client error instead of a server error", async () => {
    mocks.createWithdrawal.mockRejectedValue(new Error("INSUFFICIENT_BALANCE"));

    const response = await POST(request({ amount: 100, phoneNumber: "254712345678" }));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Insufficient balance" });
  });

  it("rejects invalid phone numbers and values outside the database amount range", async () => {
    const invalidPhone = await POST(request({ amount: 100, phoneNumber: "25471234567" }));
    const excessiveAmount = await POST(request({ amount: 100000000, phoneNumber: "254712345678" }));

    expect(invalidPhone.status).toBe(400);
    expect(excessiveAmount.status).toBe(400);
    expect(mocks.createWithdrawal).not.toHaveBeenCalled();
  });

  it("returns forbidden when the requester is not a vendor", async () => {
    mocks.createWithdrawal.mockRejectedValue(new Error("VENDOR_REQUIRED"));

    const response = await POST(request({ amount: 100, phoneNumber: "254712345678" }));

    expect(response.status).toBe(403);
  });
});
