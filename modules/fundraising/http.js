import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { requireFundraisingAdminRole } from "./fundraising-admin.service.js";

export const financeRoles = ["super_admin", "finance"];
export const moderationRoles = ["super_admin", "moderator"];
export function fundraisingJson(value, status = 200) {
  return new NextResponse(JSON.stringify(value, (_, v) => typeof v === "bigint" ? v.toString() : v), {
    status, headers: { "Content-Type": "application/json", "Cache-Control": "private, no-store" },
  });
}
export async function fundraisingAccess(request, roles, scope) {
  const actor = roles ? await requireFundraisingAdminRole(request, roles) : await auth().then(({ userId }) => ({ userId, authorized: Boolean(userId) }));
  if (!actor.authorized) return { response: fundraisingJson({ error: actor.userId ? "Forbidden" : "Unauthorized" }, actor.userId ? 403 : 401) };
  const limit = await checkRateLimit(`fundraising:${scope}:${actor.userId}`, request.method === "GET" ? 60 : 10, 60_000, { failClosed: true });
  if (!limit.allowed) return { response: fundraisingJson({ error: limit.status === 503 ? "Service temporarily unavailable" : "Too many requests. Try again shortly." }, limit.status || 429) };
  return actor;
}
export function fundraisingError(error) {
  if (error.name === "ZodError" || error instanceof SyntaxError) return fundraisingJson({ error: "Invalid request" }, 400);
  // Only domain error codes are safe to expose; never expose DB/provider details.
  if (/^[A-Z][A-Z0-9_]+$/.test(error.message || "")) return fundraisingJson({ error: error.message }, 409);
  return fundraisingJson({ error: "Unable to complete this request" }, 500);
}
