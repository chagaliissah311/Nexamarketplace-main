import { describe, expect, it } from "vitest";
import { assertFundraisingDisputeTransition, canTransitionFundraisingDispute } from "../../modules/fundraising/dispute-state.js";

describe("fundraising dispute state machine", () => {
  it("allows only the normal open-to-resolution paths", () => {
    expect(canTransitionFundraisingDispute(null, "open")).toBe(true);
    expect(canTransitionFundraisingDispute("open", "refund_pending")).toBe(true);
    expect(canTransitionFundraisingDispute("open", "rejected")).toBe(true);
    expect(canTransitionFundraisingDispute("refund_pending", "refunded")).toBe(true);
    expect(canTransitionFundraisingDispute("refund_pending", "rejected")).toBe(false);
    expect(canTransitionFundraisingDispute("refunded", "open")).toBe(false);
  });

  it("allows resolved disputes to reopen only for campaign cancellation", () => {
    expect(canTransitionFundraisingDispute("rejected", "open")).toBe(false);
    expect(canTransitionFundraisingDispute("cancelled", "open", "campaign_cancelled")).toBe(true);
    expect(() => assertFundraisingDisputeTransition("refund_pending", "rejected")).toThrow("INVALID_FUNDRAISING_DISPUTE_TRANSITION");
  });
});