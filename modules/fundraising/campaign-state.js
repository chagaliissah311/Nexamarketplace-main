const allowedCampaignTransitions = Object.freeze({
  draft: ["draft", "pending_review", "cancelled"],
  pending_review: ["draft", "active", "rejected", "cancelled"],
  active: ["paused", "cancelled"],
  paused: ["active", "cancelled"],
  rejected: ["cancelled"],
  completed: [],
  cancelled: [],
});

export function assertCampaignStatusTransition(currentStatus, nextStatus) {
  if (!allowedCampaignTransitions[currentStatus]?.includes(nextStatus)) {
    throw new Error("INVALID_CAMPAIGN_STATUS_TRANSITION");
  }
}
