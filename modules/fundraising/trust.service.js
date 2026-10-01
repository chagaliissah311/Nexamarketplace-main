import { z } from "zod";
import { campaignRiskFacts, listTrustCampaigns, reportCampaign, reviewCampaignReport } from "./trust.repository.js";

// Signals prompt human review; popularity alone must never stop a fundraiser.
export function scoreCampaignRisk({ duplicateIds = [], reports = 0, attempts = 0, failures = 0, maxDonorAttempts = 0 }) {
  const reasons = [];
  let score = 0;
  if (duplicateIds.length) { score += 40; reasons.push("Matching title or story on another campaign"); }
  if (reports) { score += Math.min(40, reports * 20); reasons.push(`${reports} unresolved report(s)`); }
  if (attempts >= 30) { score += 20; reasons.push("30 or more donation attempts in 10 minutes"); }
  if (failures >= 5 && failures * 2 >= attempts) { score += 20; reasons.push("High recent payment failure rate"); }
  if (attempts >= 10 && maxDonorAttempts >= 5) { score += 25; reasons.push("Repeated checkout attempts by one donor"); }
  return { score: Math.min(100, score), flagged: score >= 40, reasons, duplicateIds };
}

export async function getFundraisingTrustQueue() {
  const campaigns = await listTrustCampaigns();
  const rows = await Promise.all(campaigns.map(async (campaign) => ({ ...campaign, risk: scoreCampaignRisk(await campaignRiskFacts(campaign)) })));
  return rows.filter((row) => row.status === "pending_review" || row.risk.score > 0)
    .sort((a, b) => b.risk.score - a.risk.score);
}

export function reportFundraisingCampaign(actorId, slug, input) {
  const parsed = z.object({ reason: z.enum(["suspected_fraud", "duplicate", "misleading", "other"]), details: z.string().trim().min(10).max(2000) }).strict().parse(input);
  return reportCampaign(actorId, z.string().min(1).max(160).parse(slug), parsed);
}

export function reviewFundraisingReport(actorId, input) {
  return reviewCampaignReport(actorId, z.object({ reportId: z.string().min(1), status: z.enum(["reviewing", "actioned", "dismissed"]), note: z.string().trim().min(5).max(1000) }).strict().parse(input));
}
