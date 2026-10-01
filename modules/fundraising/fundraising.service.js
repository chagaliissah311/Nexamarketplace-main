import { z } from "zod";
import { createFundraisingAuditLog } from "./fundraising.repository.js";

const fundraisingEntityTypes = [
  "CAMPAIGN",
  "CAMPAIGN_CATEGORY",
  "CAMPAIGN_UPDATE",
  "DONATION",
  "DONOR_PROFILE",
  "PAYOUT",
  "PAYOUT_REQUEST",
  "KYC_SUBMISSION",
  "CAMPAIGN_REPORT",
];

const jsonValue = z.json();
const fundraisingAuditInput = z.object({
  actorId: z.string().trim().min(1).optional(),
  actorType: z.enum(["USER", "SYSTEM"]).default("USER"),
  action: z.string().trim().min(1).max(100),
  entity: z.object({
    type: z.enum(fundraisingEntityTypes),
    id: z.string().trim().min(1),
  }),
  campaignId: z.string().trim().min(1).optional(),
  before: jsonValue.optional(),
  after: jsonValue.optional(),
  ipAddress: z.string().trim().max(255).optional(),
}).superRefine((entry, context) => {
  if (entry.actorType === "USER" && !entry.actorId) {
    context.addIssue({ code: "custom", path: ["actorId"], message: "A user actor ID is required" });
  }
});

export async function appendFundraisingAuditLog(input) {
  const entry = fundraisingAuditInput.parse(input);
  const details = {
    actorType: entry.actorType,
    ...(entry.before === undefined ? {} : { before: entry.before }),
    ...(entry.after === undefined ? {} : { after: entry.after }),
    ...(entry.ipAddress ? { ipAddress: entry.ipAddress } : {}),
  };

  return createFundraisingAuditLog({
    userId: entry.actorId || null,
    campaignId: entry.campaignId || null,
    entityType: `FUNDRAISING_${entry.entity.type}`,
    entityId: entry.entity.id,
    action: entry.action,
    details,
    createdAt: new Date(),
  });
}