import { z } from "zod";
import { auth, currentUser } from "@clerk/nextjs/server";
import { requireAdmin } from "@/lib/adminAuth";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { createAuditLog, isAdministrationUserAdmin } from "@/modules/administration";
import { appendFundraisingAuditLog } from "./fundraising.service.js";
import { listFundraisingCampaignModerationQueue, moderateFundraisingCampaignIfPending } from "./fundraising.repository.js";
import {
  disableFundraisingAdminMembership,
  findFundraisingAdminMembership,
  findFundraisingAdminTargetUser,
  listFundraisingAdminMemberships,
  upsertFundraisingAdminMembership,
} from "./admin.repository.js";

const moderationInput = z.object({
  campaignId: z.string().trim().min(1),
  decision: z.enum(["approve", "reject", "request_changes"]),
  note: z.string().trim().max(1000).optional().default(""),
}).strict().superRefine((input, context) => {
  if (input.decision !== "approve" && input.note.length < 5) {
    context.addIssue({ code: "custom", path: ["note"], message: "A note is required for rejection or requested changes" });
  }
});

export async function getFundraisingModerationQueue() {
  return listFundraisingCampaignModerationQueue("pending_review");
}

export async function moderateFundraisingCampaign(actorId, input) {
  const parsed = moderationInput.parse(input);
  const nextStatus = parsed.decision === "approve" ? "active" : parsed.decision === "reject" ? "rejected" : "draft";
  const data = {
    status: nextStatus,
    moderationNote: parsed.note || null,
    publishedAt: nextStatus === "active" ? new Date() : null,
  };
  const updated = await moderateFundraisingCampaignIfPending(parsed.campaignId, data);
  if (!updated) throw new Error("CAMPAIGN_NOT_PENDING_REVIEW");

  await appendFundraisingAuditLog({
    actorId,
    action: `CAMPAIGN_${parsed.decision.toUpperCase()}`,
    entity: { type: "CAMPAIGN", id: updated.id },
    campaignId: updated.id,
    before: { status: "pending_review" },
    after: { status: nextStatus, note: parsed.note || null },
  });
  return { id: updated.id, slug: updated.slug, title: updated.title, status: updated.status, moderationNote: updated.moderationNote };
}

export const FUNDRAISING_ADMIN_ROLES = ["super_admin", "moderator", "finance"];

export async function getFundraisingAdminRole(userId) {
  if (await isAdministrationUserAdmin(userId).catch(() => false)) return "super_admin";
  const membership = await findFundraisingAdminMembership(userId);
  if (membership) return membership.isActive ? membership.role : null;
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (!adminEmail) return null;
  const user = await currentUser();
  const email = user?.emailAddresses?.find((entry) => entry.id === user.primaryEmailAddressId)?.emailAddress?.toLowerCase();
  return email === adminEmail ? "super_admin" : null;
}

export async function requireFundraisingAdminRole(request, allowedRoles = FUNDRAISING_ADMIN_ROLES) {
  const { userId } = await auth();
  if (!userId) return { authorized: false, userId: null, role: null, reason: "Unauthorized" };

  const method = request.method?.toUpperCase() || "GET";
  const limit = await checkRateLimit(`fundraising-admin:${userId}:${method}`, method === "GET" ? 120 : 30, 60_000, { failClosed: true });
  if (!limit.allowed) return { authorized: false, userId, role: null, reason: "Too many requests", status: 429 };

  let role = null;
  if (await isAdministrationUserAdmin(userId).catch(() => false)) {
    role = "super_admin";
  } else {
    const membership = await findFundraisingAdminMembership(userId);
    if (membership) {
      role = membership.isActive ? membership.role : null;
    } else {
      const legacyAdmin = await requireAdmin(request);
      role = legacyAdmin.authorized ? "super_admin" : null;
      if (!role) return { authorized: false, userId, role: null, reason: legacyAdmin.reason || "Forbidden" };
    }
  }

  const authorized = Boolean(role && allowedRoles.includes(role));
  if (!authorized) return { authorized: false, userId, role, reason: "Forbidden" };
  return { authorized: true, userId, role };
}

const roleInput = z.object({
  userId: z.string().trim().min(1),
  role: z.enum(FUNDRAISING_ADMIN_ROLES),
}).strict();

export async function grantFundraisingAdminRole(actorId, input) {
  const parsed = roleInput.parse(input);
  if (actorId === parsed.userId && parsed.role !== "super_admin") throw new Error("CANNOT_DOWNGRADE_SELF");
  const target = await findFundraisingAdminTargetUser(parsed.userId);
  if (!target) throw new Error("ADMIN_TARGET_NOT_FOUND");
  const membership = await upsertFundraisingAdminMembership(parsed.userId, parsed.role, actorId);
  await createAuditLog({
    userId: actorId,
    entityType: "FUNDRAISING_ADMIN_MEMBERSHIP",
    entityId: membership.id,
    action: "FUNDRAISING_ADMIN_ROLE_GRANTED",
    details: { targetUserId: parsed.userId, role: parsed.role },
  });
  return membership;
}

export async function revokeFundraisingAdminRole(actorId, userId) {
  const targetUserId = z.string().trim().min(1).max(255).parse(userId);
  if (actorId === targetUserId) throw new Error("CANNOT_REVOKE_SELF");
  const target = await findFundraisingAdminTargetUser(targetUserId);
  if (!target) throw new Error("ADMIN_TARGET_NOT_FOUND");
  const membership = await disableFundraisingAdminMembership(targetUserId, actorId);
  await createAuditLog({
    userId: actorId,
    entityType: "FUNDRAISING_ADMIN_MEMBERSHIP",
    entityId: membership.id,
    action: "FUNDRAISING_ADMIN_ROLE_REVOKED",
    details: { targetUserId },
  });
  return { userId: targetUserId, isActive: false };
}

export async function getFundraisingAdminMemberships() {
  const rows = await listFundraisingAdminMemberships();
  return rows.map(({ user, ...row }) => ({ ...row, userName: user.name, userEmail: user.email }));
}