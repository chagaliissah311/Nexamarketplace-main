import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  cancel: vi.fn(),
  resume: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth }));
vi.mock("@/modules/fundraising", () => ({
  cancelMonthlyFundraisingDonation: mocks.cancel,
  resumeMonthlyFundraisingDonation: mocks.resume,
}));

import { POST as cancelPost } from "@/app/api/fundraising/recurring/[id]/cancel/route.js";
import { POST as resumePost } from "@/app/api/fundraising/recurring/[id]/resume/route.js";

describe("fundraising recurring plan controls", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth.mockResolvedValue({ userId: "donor-1" });
    mocks.cancel.mockResolvedValue({ id: "plan-1", status: "cancelled" });
    mocks.resume.mockResolvedValue({ id: "plan-1", status: "active" });
  });

  it("cancels only the authenticated donor's plan", async () => {
    const response = await cancelPost(new Request("https://example.test/api/fundraising/recurring/plan-1/cancel", { method: "POST" }), { params: Promise.resolve({ id: "plan-1" }) });
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ id: "plan-1", status: "cancelled" });
    expect(mocks.cancel).toHaveBeenCalledWith("donor-1", "plan-1");
  });

  it("requires authentication before resuming a plan", async () => {
    mocks.auth.mockResolvedValue({ userId: null });
    const response = await resumePost(new Request("https://example.test/api/fundraising/recurring/plan-1/resume", { method: "POST" }), { params: Promise.resolve({ id: "plan-1" }) });
    expect(response.status).toBe(401);
    expect(mocks.resume).not.toHaveBeenCalled();
  });
});