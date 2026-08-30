import { findReferralForUser, findReferrals, findUserByEmail, insertReferral } from "./referrals.repository.js";
import { buildReferralCode } from "@/lib/referralShare";

export async function getReferralSummary(userId) {
  const referrals = await findReferrals(userId);
  const referralCode = buildReferralCode(userId);

  return {
    referralCode,
    totalReferrals: referrals.length,
    totalRewards: Math.round(referrals.reduce((sum, item) => sum + Number(item.rewardAmount), 0)),
    referrals,
  };
}

export async function referUser(userId, email) {
  const normalized = String(email || "").toLowerCase().trim();
  if (!normalized) throw new Error("EMAIL_REQUIRED");

  const referred = await findUserByEmail(normalized);
  if (!referred) throw new Error("USER_NOT_FOUND");
  if (referred.id === userId) throw new Error("SELF_REFERRAL");
  if (await findReferralForUser(referred.id)) throw new Error("ALREADY_REFERRED");

  return insertReferral(userId, referred.id);
}
