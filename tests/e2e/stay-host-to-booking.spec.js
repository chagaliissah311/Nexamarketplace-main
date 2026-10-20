import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { expect, test } from "@playwright/test";

const ownerState = process.env.PLAYWRIGHT_STAY_OWNER_STATE;
const guestState = process.env.PLAYWRIGHT_STAY_GUEST_STATE;
const enabled = process.env.STAY_PAYMENT_MODE === "mock"
  && process.env.PLAYWRIGHT_ALLOW_DB_WRITES === "1"
  && process.env.PLAYWRIGHT_STAY_NONPROD_CONFIRMED === "1"
  && ownerState && guestState
  && fs.existsSync(ownerState) && fs.existsSync(guestState);

test.skip(!enabled, "Requires test-only mock mode, explicit test-database write confirmation, and host/guest Clerk states.");

function getUserIdFromAuthState(statePath) {
  const state = JSON.parse(fs.readFileSync(statePath, "utf8"));
  const sessionToken = state.cookies.find((cookie) => cookie.name === "__session")?.value;
  let userId;
  try {
    userId = JSON.parse(Buffer.from(sessionToken.split(".")[1], "base64url").toString()).sub;
  } catch {
    throw new Error("The saved Playwright auth state has no valid Clerk session.");
  }
  if (typeof userId !== "string" || !userId.startsWith("user_")) {
    throw new Error("The saved Playwright auth state has no valid Clerk user.");
  }
  return userId;
}

async function ensureHostStoreFixture(db, userId, tag) {
  return db.$transaction(async (tx) => {
    const existingStore = await tx.store.findUnique({
      where: { userId },
      select: { id: true, status: true, isActive: true, storeType: true },
    });
    if (existingStore) {
      if (existingStore.status !== "approved" || !existingStore.isActive || existingStore.storeType !== "RENTALS") {
        throw new Error("The Playwright host has an existing store that is not an approved, active rental store.");
      }
      return { storeId: existingStore.id, createdStore: false, createdUser: false };
    }

    const existingUser = await tx.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!existingUser) {
      await tx.user.create({
        data: {
          id: userId,
          name: "Stay Playwright Host",
          email: `stay-e2e-${tag}@stay-playwright.invalid`,
          role: "VENDOR",
        },
      });
    }
    const store = await tx.store.create({
      data: {
        userId,
        name: `Stay Playwright Host ${tag}`,
        username: `stay-playwright-${tag}`,
        description: "Temporary approved rental store for the guarded stay browser journey.",
        status: "approved",
        isActive: true,
        storeType: "RENTALS",
        logo: "/placeholder.png",
        email: `stay-e2e-${tag}@stay-playwright.invalid`,
        contact: "0712345678",
        address: "Test address",
        town: "Testtown",
        city: "Testtown",
        subCounty: "Testtown",
      },
      select: { id: true },
    });
    return { storeId: store.id, createdStore: true, createdUser: !existingUser };
  });
}

async function ensureGuestUserFixture(db, userId, tag) {
  const existingUser = await db.user.findUnique({ where: { id: userId }, select: { id: true } });
  if (existingUser) return false;
  await db.user.create({
    data: {
      id: userId,
      name: "Stay Playwright Guest",
      email: `stay-guest-${tag}@stay-playwright.invalid`,
      role: "BUYER",
    },
  });
  return true;
}

async function removeStayFixture(db, title) {
  const product = await db.product.findFirst({ where: { name: title }, select: { id: true } });
  if (!product) return;
  const accommodation = await db.accommodation.findUnique({
    where: { productId: product.id },
    select: { id: true, units: { select: { id: true } } },
  });
  if (!accommodation) {
    await db.product.delete({ where: { id: product.id } });
    return;
  }
  const unitIds = accommodation.units.map(({ id }) => id);
  const bookings = unitIds.length
    ? await db.stayBooking.findMany({ where: { unitId: { in: unitIds } }, select: { id: true } })
    : [];
  const bookingIds = bookings.map(({ id }) => id);
  const attempts = bookingIds.length
    ? await db.stayPaymentAttempt.findMany({ where: { bookingId: { in: bookingIds } }, select: { id: true } })
    : [];
  const attemptIds = attempts.map(({ id }) => id);

  await db.$transaction(async (tx) => {
    if (attemptIds.length) await tx.unmatchedPayment.deleteMany({ where: { attemptId: { in: attemptIds } } });
    if (bookingIds.length) {
      await tx.refundRecord.deleteMany({ where: { bookingId: { in: bookingIds } } });
      await tx.stayPaymentAttempt.deleteMany({ where: { bookingId: { in: bookingIds } } });
      await tx.stayBooking.deleteMany({ where: { id: { in: bookingIds } } });
    }
    if (unitIds.length) {
      await tx.availabilityBlock.deleteMany({ where: { unitId: { in: unitIds } } });
      await tx.ratePlan.deleteMany({ where: { unitId: { in: unitIds } } });
      await tx.accommodationUnit.deleteMany({ where: { id: { in: unitIds } } });
    }
    await tx.accommodation.delete({ where: { id: accommodation.id } });
    await tx.product.delete({ where: { id: product.id } });
  });
}

async function removeHostStoreFixture(db, hostUserId, hostStoreFixture) {
  if (hostStoreFixture.createdStore) {
    await db.store.delete({ where: { id: hostStoreFixture.storeId } });
  }
  if (hostStoreFixture.createdUser) {
    await db.user.delete({ where: { id: hostUserId } });
  }
}

test("host creates a stay, guest mock-books it, host sees it, and guest cancellation requires a refund", async ({ browser }) => {
  test.setTimeout(300_000);
  const databaseUrl = process.env.STAY_CONCURRENCY_TEST_DATABASE_URL;
  const allowedHost = process.env.STAY_CONCURRENCY_TEST_ALLOWED_HOST?.toLowerCase().replace(/-pooler(?=\.|$)/, "");
  if (!databaseUrl || !allowedHost || new URL(databaseUrl).hostname.toLowerCase().replace(/-pooler(?=\.|$)/, "") !== allowedHost) {
    throw new Error("The stays Playwright journey requires the allow-listed test database.");
  }
  const hostUserId = getUserIdFromAuthState(ownerState);
  const guestUserId = getUserIdFromAuthState(guestState);
  if (hostUserId === guestUserId) throw new Error("The host and guest auth states must belong to different test accounts.");
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 2 });
  const db = new PrismaClient({ adapter: new PrismaPg(pool) });
  const baseURL = process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:3000";
  let host;
  let guest;
  const tag = randomUUID();
  let hostStoreFixture;
  let guestUserCreated = false;
  const title = `E2E stay ${tag}`;
  const location = `Testtown ${tag}`;
  const gotoApp = (page, route) => page.goto(route, {
    waitUntil: "domcontentloaded",
    timeout: 180_000,
  });

  try {
    host = await browser.newContext({ baseURL, storageState: ownerState, viewport: { width: 390, height: 844 } });
    guest = await browser.newContext({ baseURL, storageState: guestState, viewport: { width: 390, height: 844 } });
    await db.$queryRaw`SELECT 1`;
    hostStoreFixture = await ensureHostStoreFixture(db, hostUserId, tag);
    guestUserCreated = await ensureGuestUserFixture(db, guestUserId, tag);
    const hostPage = await host.newPage();
    await gotoApp(hostPage, "/store/rentals/new");
    await hostPage.getByRole("link", { name: /whole place/i }).click();
    await hostPage.getByLabel("Listing title").fill(title);
    await hostPage.getByLabel("Location").fill(location);
    await hostPage.getByLabel("Description").fill("Short stay created by the guarded Playwright journey.");
    await hostPage.getByLabel("Nightly price (KES)").fill("1250");
    await hostPage.getByLabel("Cleaning fee (KES)").fill("0");
    await hostPage.getByRole("button", { name: "Publish short stay" }).click();
    await expect(hostPage).toHaveURL(/\/store\/rentals\/stays$/);
    await expect(hostPage.getByText(title)).toBeVisible();

    const checkIn = new Date();
    checkIn.setUTCDate(checkIn.getUTCDate() + 2);
    const checkOut = new Date(checkIn);
    checkOut.setUTCDate(checkOut.getUTCDate() + 2);
    const dateValue = (value) => value.toISOString().slice(0, 10);
    const guestPage = await guest.newPage();
    await gotoApp(guestPage, "/rentals?tab=stays");
    await guestPage.getByLabel("Location").fill(location);
    await guestPage.getByLabel("Check-in").fill(dateValue(checkIn));
    await guestPage.getByLabel("Check-out").fill(dateValue(checkOut));
    await guestPage.getByRole("button", { name: "Search stays" }).click();
    const result = guestPage.getByRole("link", { name: new RegExp(title) });
    await expect(result).toBeVisible();
    await result.click();
    await expect(guestPage.getByRole("heading", { name: title })).toBeVisible();
    await guestPage.getByLabel("Check-in").fill(dateValue(checkIn));
    await guestPage.getByLabel("Check-out").fill(dateValue(checkOut));
    await expect(guestPage.getByText("Total:")).toBeVisible();
    await expect(guestPage.getByLabel("Payment method")).toHaveValue("MOCK");
    await guestPage.getByRole("button", { name: "Hold dates and pay" }).click();
    await expect(guestPage.getByText("Mock payment verified; booking confirmed.")).toBeVisible({ timeout: 30_000 });

    await gotoApp(guestPage, "/rentals/bookings");
    const guestBooking = guestPage.locator("article").filter({ hasText: title });
    await expect(guestBooking).toContainText("CONFIRMED");

    const hostBookings = await host.newPage();
    await gotoApp(hostBookings, "/rentals/bookings");
    const hostBooking = hostBookings.locator("article").filter({ hasText: title });
    await expect(hostBooking).toContainText("Host reservation");
    await expect(hostBooking).toContainText("CONFIRMED");

    const booking = await db.stayBooking.findFirst({
      where: { unit: { accommodation: { product: { name: title } } } },
      select: { id: true, paymentAttempts: { select: { status: true, verifiedAmount: true } } },
    });
    expect(booking?.paymentAttempts).toHaveLength(1);
    expect(booking?.paymentAttempts[0].status).toBe("SUCCEEDED");
    expect(Number(booking?.paymentAttempts[0].verifiedAmount)).toBe(2500);

    await guestBooking.getByRole("button", { name: "Cancel booking" }).click();
    await expect(guestBooking).toContainText("CANCELLED");
    await expect(guestBooking).toContainText("Refund: REQUIRED");
    await expect(db.refundRecord.findUnique({ where: { bookingId: booking.id } }))
      .resolves.toMatchObject({ status: "REQUIRED", amount: 2500 });
  } finally {
    const closeResults = await Promise.allSettled([host?.close(), guest?.close()].filter(Boolean));
    try {
      await removeStayFixture(db, title);
      if (hostStoreFixture) await removeHostStoreFixture(db, hostUserId, hostStoreFixture);
      if (guestUserCreated) await db.user.delete({ where: { id: guestUserId } });
    } finally {
      await db.$disconnect();
      await pool.end();
    }
    const closeFailure = closeResults.find((result) => result.status === "rejected");
    if (closeFailure) throw closeFailure.reason;
  }
});
