import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { findVendorStore, updateAvailability } from "@/modules/rentals";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/store/rentals/availability" });

function isSameOrigin(request) {
  const requestOrigin = new URL(request.url).origin;
  const origin = request.headers.get("origin");
  const referer = request.headers.get("referer");
  if (origin) return origin === requestOrigin;
  if (!referer) return false;
  try {
    return new URL(referer).origin === requestOrigin;
  } catch {
    return false;
  }
}

function statusForReason(reason) {
  if (reason === "NOT_FOUND") return 404;
  if (reason === "CONFLICT_OR_NOT_FOUND") return 409;
  if (reason === "CONFLICT") return 409;
  if (reason === "AT_MAXIMUM" || reason === "AT_MINIMUM") return 409;
  if (reason === "NOT_CONFIGURED") return 409;
  return 400;
}

export async function PATCH(request) {
  let userId;
  try {
    ({ userId } = await auth());
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isSameOrigin(request)) return NextResponse.json({ error: "Origin check failed" }, { status: 403 });

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`store-rental-availability:${userId}:${ip}`, 60, 60000);
    if (!limit.allowed) return NextResponse.json({ error: "Too many requests", retryAfter: limit.resetAt }, { status: 429 });

    const body = await request.json();
    const { rentalId, action, totalUnits, availableUnits, value } = body || {};
    if (typeof rentalId !== "string" || rentalId.length < 1 || rentalId.length > 128 || typeof action !== "string") {
      return NextResponse.json({ error: "Invalid rental availability request" }, { status: 400 });
    }

    // The listing owner is derived from Clerk, never from browser-submitted IDs.
    const store = await findVendorStore(userId);
    if (!store) return NextResponse.json({ error: "Store not found" }, { status: 404 });

    const result = await updateAvailability({ rentalId, storeId: store.id, action, totalUnits, availableUnits, value });
    if (!result.ok) {
      const status = statusForReason(result.reason);
      const error = result.reason === "CONFLICT" ? "Availability changed elsewhere. Refresh and try again." :
        result.reason === "NOT_CONFIGURED" ? "Configure this listing's unit counts first." :
        result.reason === "AT_MAXIMUM" ? "All units are already available." :
        result.reason === "AT_MINIMUM" ? "No units are currently available." :
        result.reason === "INVALID_COUNT" ? "Enter a valid unit count within the listing total." :
        result.reason === "INVALID_ACTION" ? "Unsupported availability action." :
        "Rental not found or not authorized.";
      return NextResponse.json({ error }, { status });
    }

    return NextResponse.json({ rental: result.rental });
  } catch (error) {
    log.error({ userId, error: { message: error?.message } }, "Rental availability update failed");
    return NextResponse.json({ error: "Failed to update rental availability" }, { status: 500 });
  }
}
