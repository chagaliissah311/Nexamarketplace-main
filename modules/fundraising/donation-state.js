import { z } from "zod";

export const donationStatusSchema = z.enum([
  "initiated",
  "pending",
  "confirmed",
  "failed",
  "refunded",
]);

const allowedTransitions = Object.freeze({
  initiated: ["pending"],
  pending: ["confirmed", "failed"],
  confirmed: ["refunded"],
  failed: [],
  refunded: [],
});

export function canTransitionDonationStatus(currentStatus, nextStatus) {
  const current = donationStatusSchema.safeParse(currentStatus);
  const next = donationStatusSchema.safeParse(nextStatus);
  return current.success && next.success && allowedTransitions[current.data].includes(next.data);
}

export function assertDonationStatusTransition(currentStatus, nextStatus) {
  if (!canTransitionDonationStatus(currentStatus, nextStatus)) {
    throw new Error("INVALID_DONATION_STATUS_TRANSITION");
  }
}