import { findActivePlan, findActivePlans, findActiveUserPlan, findPlanBySlug, findUserSubscriptions, insertPlan, insertUserSubscription } from "./subscriptions.repository.js";

export { findActivePlans as listSubscriptionPlans, findUserSubscriptions as listUserSubscriptions };

export async function createSubscriptionPlan(data) {
  const storeId = String(data?.storeId || "").trim();
  const name = String(data?.name || "").trim();
  const slug = String(data?.slug || "").trim().toLowerCase();
  const price = Number(data?.price);
  if (!storeId || !name || !slug || !Number.isFinite(price) || price <= 0) throw new Error("storeId, name, slug, and a positive price are required");
  if (await findPlanBySlug(slug)) throw new Error("PLAN_SLUG_EXISTS");
  return insertPlan({ storeId, name, slug, price, description: data.description || null, interval: data.interval || "month", trialDays: Math.max(0, Number(data.trialDays) || 0) });
}

export async function subscribeUser(userId, planId) {
  const plan = await findActivePlan(planId);
  if (!plan) throw new Error("PLAN_NOT_FOUND");
  if (await findActiveUserPlan(userId, plan.id)) throw new Error("ALREADY_SUBSCRIBED");
  const now = new Date();
  const intervalDays = plan.interval === "year" ? 365 : 30;
  return insertUserSubscription({ userId, planId: plan.id, status: "ACTIVE", startsAt: now, endsAt: new Date(now.getTime() + intervalDays * 86_400_000), trialEndsAt: plan.trialDays > 0 ? new Date(now.getTime() + plan.trialDays * 86_400_000) : null });
}
