import { getAuth, auth } from "@clerk/nextjs/server";
import { currentUser } from "@clerk/nextjs/server";

const ADMIN_EMAIL = process.env.ADMIN_EMAIL?.toLowerCase();

/**
 * Require admin privileges.
 * Safe to call from App Router route handlers (with `request`),
 * or from Pages Router API routes. Will not crash if imported elsewhere.
 */
export async function requireAdmin(request) {
  let userId = null;
  let sessionClaims = null;

  // ✅ Only call getAuth if a Request object is passed in (App Router route handler)
  if (request && typeof request === "object") {
    try {
      const authResult = getAuth(request);
      if (authResult) {
        userId = authResult.userId;
        sessionClaims = authResult.sessionClaims;
      }
    } catch (e) {
      console.warn("getAuth failed outside a route handler:", e);
    }
  }

  // ✅ Fallback: use auth() if available (Pages Router API routes)
  if (!userId) {
    try {
      const authResult = await auth();
      if (authResult) {
        userId = authResult.userId;
        sessionClaims = authResult.sessionClaims;
      }
    } catch (e) {
      console.warn("auth() not available in this context:", e);
    }
  }

  if (!userId) {
    return { authorized: false, reason: "Unauthorized" };
  }

  // 1. Fast path: check role from session claims
  const claimRole = sessionClaims?.metadata?.role || "";
  if (claimRole === "admin" && ADMIN_EMAIL && sessionClaims?.email === ADMIN_EMAIL) {
    return { authorized: true, userId, isSuperAdmin: true };
  }

  // 2. Fallback: check email from session claims
  const claimEmail = (
    sessionClaims?.email ||
    sessionClaims?.primary_email_address ||
    ""
  ).toLowerCase();

  if (ADMIN_EMAIL && claimEmail === ADMIN_EMAIL) {
    return { authorized: true, userId, isSuperAdmin: true };
  }

  // 3. Fallback: fetch full user from Clerk API
  try {
    const user = await currentUser();
    if (user) {
      const emails = user.emailAddresses.map((e) =>
        e.emailAddress.toLowerCase()
      );
      if (ADMIN_EMAIL && emails.includes(ADMIN_EMAIL)) {
        return { authorized: true, userId, isSuperAdmin: true };
      }
    }
  } catch (error) {
    console.error("Clerk currentUser() error:", error);
  }

  return { authorized: false, reason: "Forbidden" };
}
