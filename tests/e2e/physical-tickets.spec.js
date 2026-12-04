import { test, expect } from "@playwright/test";
import pg from "pg";

function requireTestDatabase() {
  const testUrl = process.env.TEST_DATABASE_URL;
  const appUrl = process.env.PLAYWRIGHT_APPLICATION_DATABASE_URL;
  if (!testUrl) throw new Error("TEST_DATABASE_URL is required for physical-ticket E2E.");
  if (!appUrl) throw new Error("Application database guard is missing.");
  if (new URL(testUrl).hostname === new URL(appUrl).hostname) {
    throw new Error("TEST_DATABASE_URL must not match DATABASE_URL.");
  }
}

async function withDatabase(body) {
  requireTestDatabase();
  const pool = new pg.Pool({
    connectionString: process.env.TEST_DATABASE_URL,
    ssl: process.env.TEST_DATABASE_URL.includes("localhost") || process.env.TEST_DATABASE_URL.includes("127.0.0.1")
      ? false
      : { rejectUnauthorized: true },
  });
  try {
    await body(pool);
  } finally {
    await pool.end();
  }
}

async function findSeedCode(pool) {
  const result = await pool.query(`
    SELECT t."shortCode"
    FROM "Ticket" t
    JOIN "TicketBatch" b ON b.id = t."physicalBatchId"
    WHERE b.label = 'Physical-ticket dev seed'
      AND t."paymentStatus" = 'UNPAID'
    ORDER BY t."createdAt" ASC
    LIMIT 1
  `);
  return result.rows[0]?.shortCode;
}

test("physical-ticket public pay page exposes stored test fixture", async ({ page }) => {
  await withDatabase(async (pool) => {
    const code = await findSeedCode(pool);
    expect(code).toBeTruthy();
    await page.goto(`/t/${code}`);
    await expect(page).toHaveURL(new RegExp(`/t/${code}$`));
    await expect(page.getByText("Campus Got Talent", { exact: false }).first()).toBeVisible();
    await expect(page.getByText("Forestry Grounds", { exact: false }).first()).toBeVisible();
  });
});

test("physical-ticket status endpoint refuses malformed codes", async ({ request }) => {
  const response = await request.get("/api/physical-tickets/public/status?code=bad");
  expect([400, 404]).toContain(response.status());
});
