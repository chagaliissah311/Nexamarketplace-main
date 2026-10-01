import prisma from "@/lib/prisma";

export async function campaignRiskFacts(campaign, db = prisma) {
  const since = new Date(Date.now() - 10 * 60_000);
  const [duplicates, reports, attempts, failures, donorAttempts] = await Promise.all([
    db.$queryRaw`SELECT id FROM "Campaign" WHERE id <> ${campaign.id}
      AND status NOT IN ('cancelled', 'rejected')
      AND (lower(regexp_replace(trim(title), '\\s+', ' ', 'g')) = lower(regexp_replace(trim(${campaign.title}), '\\s+', ' ', 'g'))
        OR md5(story) = md5(${campaign.story})) LIMIT 10`,
    db.campaignReport.count({ where: { campaignId: campaign.id, status: { in: ["open", "reviewing"] } } }),
    db.donation.count({ where: { campaignId: campaign.id, createdAt: { gte: since } } }),
    db.donation.count({ where: { campaignId: campaign.id, status: "failed", createdAt: { gte: since } } }),
    db.$queryRaw`SELECT COALESCE(MAX(attempts), 0)::int AS "maxDonorAttempts"
      FROM (SELECT COUNT(*) AS attempts FROM "Donation" WHERE "campaignId" = ${campaign.id}
        AND "donorId" IS NOT NULL AND "createdAt" >= ${since} GROUP BY "donorId") donor_attempts`,
  ]);
  return { duplicateIds: duplicates.map((row) => row.id), reports, attempts, failures, maxDonorAttempts: donorAttempts[0]?.maxDonorAttempts ?? 0 };
}

export async function listTrustCampaigns() {
  return prisma.campaign.findMany({
    where: { OR: [{ status: "pending_review" }, { reports: { some: { status: { in: ["open", "reviewing"] } } } }, { status: "active" }] },
    orderBy: { createdAt: "desc" }, take: 100,
    select: { id: true, title: true, story: true, slug: true, status: true, summary: true, createdAt: true,
      owner: { select: { name: true, email: true } },
      reports: { where: { status: { in: ["open", "reviewing"] } }, select: { id: true, reason: true, details: true, status: true } } },
  });
}

export function reportCampaign(actorId, slug, input) {
  return prisma.$transaction(async (tx) => {
    const campaign = await tx.campaign.findUnique({ where: { slug }, select: { id: true, status: true } });
    if (!campaign || !["active", "paused", "completed"].includes(campaign.status)) throw new Error("CAMPAIGN_NOT_FOUND");
    // Serialize reports per campaign so repeated clicks cannot manufacture risk.
    await tx.$queryRaw`SELECT id FROM "Campaign" WHERE id = ${campaign.id} FOR UPDATE`;
    const existing = await tx.campaignReport.findFirst({ where: { campaignId: campaign.id, reporterId: actorId, status: { in: ["open", "reviewing"] } } });
    if (existing) return { id: existing.id, status: existing.status };
    const report = await tx.campaignReport.create({ data: { campaignId: campaign.id, reporterId: actorId, ...input } });
    await trustAudit(tx, actorId, campaign.id, "CAMPAIGN_REPORT", report.id, "REPORT_OPENED", null, { reason: input.reason });
    return { id: report.id, status: report.status };
  });
}

export function trustAudit(tx, actorId, campaignId, entity, entityId, action, before, after) {
  return tx.auditLog.create({ data: { userId: actorId, campaignId, entityType: `FUNDRAISING_${entity}`, entityId, action,
    details: { actorType: actorId ? "USER" : "SYSTEM", before, after } } });
}

export function reviewCampaignReport(actorId, input) {
  return prisma.$transaction(async (tx) => {
    const report = await tx.campaignReport.findUnique({ where: { id: input.reportId } });
    if (!report) throw new Error("REPORT_NOT_FOUND");
    const updated = await tx.campaignReport.updateMany({ where: { id: report.id, status: { in: ["open", "reviewing"] } },
      data: { status: input.status, reviewNote: input.note, reviewedById: actorId, reviewedAt: new Date() } });
    if (!updated.count) throw new Error("REPORT_ALREADY_REVIEWED");
    await trustAudit(tx, actorId, report.campaignId, "CAMPAIGN_REPORT", report.id, "REPORT_REVIEWED", { status: report.status }, { status: input.status, note: input.note });
    return { id: report.id, status: input.status };
  });
}
