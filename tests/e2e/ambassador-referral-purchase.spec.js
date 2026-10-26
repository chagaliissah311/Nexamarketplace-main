import fs from "node:fs";
import { randomUUID } from "node:crypto";
import nextEnv from "@next/env";
import pg from "pg";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { expect, test } from "@playwright/test";

const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

const buyerState = process.env.PLAYWRIGHT_AMBASSADOR_BUYER_STATE;
const ambassadorState = process.env.PLAYWRIGHT_AMBASSADOR_STATE;
const adminState = process.env.PLAYWRIGHT_AMBASSADOR_ADMIN_STATE;
const eventSlug = process.env.PLAYWRIGHT_AMBASSADOR_EVENT_SLUG;
const databaseUrl = process.env.DATABASE_URL;
const allowedDatabaseHost = process.env.AMBASSADOR_E2E_ALLOWED_DB_HOST?.toLowerCase();
const enabled = process.env.AMBASSADOR_E2E_PAYMENT_MODE === "mock"
  && process.env.PLAYWRIGHT_ALLOW_DB_WRITES === "1"
  && process.env.AMBASSADOR_E2E_NONPROD_CONFIRMED === "1"
  && buyerState && ambassadorState && adminState && eventSlug
  && databaseUrl && allowedDatabaseHost
  && [buyerState, ambassadorState, adminState].every((file) => fs.existsSync(file))
  && new URL(databaseUrl).hostname.toLowerCase() === allowedDatabaseHost;

test.skip(
  !enabled,
  "Requires a disposable non-production database, explicit write confirmation, mock payment mode, event slug, and buyer/ambassador/admin Clerk states.",
);

function clerkUserId(statePath) {
  const state = JSON.parse(fs.readFileSync(statePath, "utf8"));
  const token = state.cookies?.find((cookie) => cookie.name === "__session")?.value;
  let userId;
  try {
    userId = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()).sub;
  } catch {
    throw new Error(`The Clerk state ${statePath} has no valid session.`);
  }
  if (typeof userId !== "string" || !userId.startsWith("user_")) {
    throw new Error(`The Clerk state ${statePath} has no valid user ID.`);
  }
  return userId;
}

test("referral link checkout stores attribution and exposes the settled commission", async ({ browser, baseURL }) => {
  test.skip(browser.browserType().name() !== "chromium", "Run this stateful journey once in Chromium.");
  test.setTimeout(240_000);

  const buyerUserId = clerkUserId(buyerState);
  const ambassadorUserId = clerkUserId(ambassadorState);
  const adminUserId = clerkUserId(adminState);
  if (new Set([buyerUserId, ambassadorUserId, adminUserId]).size !== 3) {
    throw new Error("Buyer, ambassador, and admin Clerk states must belong to three different accounts.");
  }

  const pool = new pg.Pool({ connectionString: databaseUrl, max: 2 });
  const db = new PrismaClient({ adapter: new PrismaPg(pool) });
  const contexts = [];
  const tag = randomUUID();

  try {
    await db.$queryRaw`SELECT 1`;
    const event = await db.event.findUnique({
      where: { slug: eventSlug },
      select: {
        id: true,
        title: true,
        status: true,
        startsAt: true,
        ticketingEnabled: true,
        productId: true,
        ticketTiers: {
          where: { isActive: true },
          orderBy: { price: "asc" },
          select: { id: true, capacity: true, soldCount: true, saleStartsAt: true, saleEndsAt: true },
        },
        ambassadorAssignments: {
          where: { status: "ACTIVE", ambassador: { status: "ACTIVE", userId: ambassadorUserId } },
          select: { ambassador: { select: { id: true, userId: true, referralCode: true } } },
        },
      },
    });
    if (!event || event.status !== "PUBLISHED" || !event.ticketingEnabled || !event.productId || event.startsAt <= new Date()) {
      throw new Error("The configured event must be published and have ticket sales enabled.");
    }
    const now = new Date();
    const tier = event.ticketTiers.find((candidate) =>
      (!candidate.capacity || candidate.soldCount < candidate.capacity)
      && (!candidate.saleStartsAt || candidate.saleStartsAt <= now)
      && (!candidate.saleEndsAt || candidate.saleEndsAt > now));
    if (!tier) throw new Error("The configured event needs an active ticket tier with remaining availability.");
    const assignment = event.ambassadorAssignments[0];
    if (!assignment) throw new Error("The ambassador state must be active and approved for the configured event.");

    const buyer = await browser.newContext({ baseURL, storageState: buyerState });
    const ambassador = await browser.newContext({ baseURL, storageState: ambassadorState });
    const admin = await browser.newContext({ baseURL, storageState: adminState });
    contexts.push(buyer, ambassador, admin);
    const buyerPage = await buyer.newPage();
    await buyerPage.route("**/api/payhero/checkout", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ redirectUrl: `${baseURL}/events/${encodeURIComponent(eventSlug)}?e2ePayment=mock` }),
      });
    });

    await buyerPage.goto(`/events/${encodeURIComponent(eventSlug)}?ref=${encodeURIComponent(assignment.ambassador.referralCode)}`);
    await expect.poll(() => buyerPage.evaluate(() => localStorage.getItem("nexa:ambassador-referral"))).not.toBeNull();
    await buyerPage.getByRole("button", { name: "Buy tickets", exact: true }).first().click();
    await expect(buyerPage.getByRole("heading", { name: event.title })).toBeVisible();
    await buyerPage.getByPlaceholder("Full name").fill("Ambassador E2E Buyer");
    await buyerPage.getByPlaceholder("Email for ticket").fill(`buyer-${tag}@ambassador-e2e.invalid`);
    await buyerPage.getByPlaceholder("Payment phone (254...)").fill("0700000010");

    const orderResponsePromise = buyerPage.waitForResponse((response) =>
      response.url().includes("/api/order") && response.request().method() === "POST");
    await buyerPage.getByRole("button", { name: /^Pay KES/ }).click();
    const orderResponse = await orderResponsePromise;
    expect(orderResponse.status()).toBe(201);
    const orderPayload = await orderResponse.json();
    expect(orderPayload.orders).toHaveLength(1);
    const orderId = orderPayload.orders[0].id;
    await expect(buyerPage).toHaveURL(/e2ePayment=mock/);

    const reconciliation = await admin.request.post(`${baseURL}/api/admin/mpesa-reconcile`, {
      data: { orderId, action: "MARK_PAID", receipt: `E2E-${tag}` },
    });
    expect(reconciliation.ok(), await reconciliation.text()).toBe(true);

    const paidOrder = await db.order.findUnique({
      where: { id: orderId },
      select: {
        userId: true,
        isPaid: true,
        ambassadorId: true,
        referralCodeUsed: true,
        attributionSource: true,
        commissionRateSnapshot: true,
        commissions: { select: { ambassadorId: true, orderId: true, ticketCount: true, commissionAmount: true, status: true } },
      },
    });
    expect(paidOrder).toMatchObject({
      userId: buyerUserId,
      isPaid: true,
      ambassadorId: assignment.ambassador.id,
      referralCodeUsed: assignment.ambassador.referralCode,
      attributionSource: "LINK",
    });
    expect(Number(paidOrder.commissionRateSnapshot)).toBeGreaterThan(0);
    expect(paidOrder.commissions).toHaveLength(1);
    expect(paidOrder.commissions[0]).toMatchObject({
      ambassadorId: assignment.ambassador.id,
      orderId,
      ticketCount: 1,
      status: "PENDING",
    });
    expect(paidOrder.commissions[0].commissionAmount).toBeGreaterThan(0n);

    const ambassadorPage = await ambassador.newPage();
    await ambassadorPage.goto("/ambassador/dashboard");
    const commissionCard = ambassadorPage.locator("article").filter({ hasText: event.title }).filter({ hasText: "pending" });
    await expect(commissionCard.first()).toBeVisible();

    const dashboardResponse = await ambassador.request.get(`${baseURL}/api/ambassadors/dashboard`);
    expect(dashboardResponse.ok()).toBe(true);
    const dashboard = await dashboardResponse.json();
    expect(JSON.stringify(dashboard)).not.toContain(`buyer-${tag}@ambassador-e2e.invalid`);
  } finally {
    await Promise.allSettled(contexts.map((context) => context.close()));
    await db.$disconnect();
    await pool.end();
  }
});
