import { getAuth, auth } from "@clerk/nextjs/server";
import { currentUser } from "@clerk/nextjs/server";

const ADMIN_EMAIL = "chagaliissah311@gmail.com";

export async function requireAdmin(request) {
  let userId = null;
  let sessionClaims = null;

  // API route / Pages Router style
  if (request && typeof request === "object") {
    try {
      const authResult = getAuth(request);
      if (authResult) {
        userId = authResult.userId;
        sessionClaims = authResult.sessionClaims;
      }
    } catch (e) {
      // getAuth failed, fall through to auth()
    }
  }

  // App Router Server Component / API route fallback
  if (!userId) {
    try {
      const authResult = await auth();
      if (authResult) {
        userId = authResult.userId;
        sessionClaims = authResult.sessionClaims;
      }
    } catch (e) {
      // auth() not available in this context
    }
  }

  if (!userId) {
    return { authorized: false, reason: "Unauthorized" };
  }

  // 1. Fast path: check email from session claims (avoids extra network hop)
  const claimEmail = (
    sessionClaims?.email ||
    sessionClaims?.primary_email_address ||
    sessionClaims?.metadata?.isAdmin ||
    ""
  ).toLowerCase();

  if (claimEmail === ADMIN_EMAIL) {
    return { authorized: true, userId, isSuperAdmin: true };
  }

  // 2. Fallback: fetch full user from Clerk API
  try {
    const user = await currentUser();
    if (user) {
      const emails = user.emailAddresses.map((e) =>
        e.emailAddress.toLowerCase()
      );
      if (emails.includes(ADMIN_EMAIL)) {
        return { authorized: true, userId, isSuperAdmin: true };
      }
    }
  } catch (error) {
    console.error("Clerk currentUser() error:", error);
  }

  return { authorized: false, reason: "Forbidden" };
}
