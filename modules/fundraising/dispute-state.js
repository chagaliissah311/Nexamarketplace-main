const allowedTransitions = Object.freeze({
  open: ["refund_pending", "refunded", "rejected", "cancelled"],
  refund_pending: ["refunded"],
  refunded: [],
  rejected: [],
  cancelled: [],
});

export function canTransitionFundraisingDispute(currentStatus, nextStatus, context) {
  if (currentStatus == null) return nextStatus === "open";
  if (context === "campaign_cancelled" && ["rejected", "cancelled"].includes(currentStatus) && nextStatus === "open") return true;
  return allowedTransitions[currentStatus]?.includes(nextStatus) ?? false;
}

export function assertFundraisingDisputeTransition(currentStatus, nextStatus, context) {
  if (!canTransitionFundraisingDispute(currentStatus, nextStatus, context)) {
    throw new Error("INVALID_FUNDRAISING_DISPUTE_TRANSITION");
  }
}