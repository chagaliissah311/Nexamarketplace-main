import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";

const databaseUrl = process.env.DATABASE_URL;
const allowedHost = process.env.STAY_CONCURRENCY_TEST_ALLOWED_HOST?.toLowerCase().replace(/-pooler(?=\.|$)/, "");
let databaseHost;
try {
  databaseHost = new URL(databaseUrl).hostname.toLowerCase().replace(/-pooler(?=\.|$)/, "");
} catch {
  process.stderr.write("Refusing cleanup check without a valid test database URL.\n");
  process.exit(1);
}
if (!allowedHost || databaseHost !== allowedHost) {
  process.stderr.write("Refusing cleanup check because the database endpoint is not allow-listed.\n");
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: databaseUrl, max: 2, connectionTimeoutMillis: 15000 });
const db = new PrismaClient({ adapter: new PrismaPg(pool) });

try {
  const products = await db.product.findMany({
    where: { name: { startsWith: "stay-it-" } },
    select: { id: true },
  });
  const productIds = products.map(({ id }) => id);
  const [users, stores, accommodations] = await Promise.all([
    db.user.count({ where: { OR: [{ name: { startsWith: "stay-it-" } }, { email: { startsWith: "stay-it-" } }] } }),
    db.store.count({ where: { username: { startsWith: "stay-it-" } } }),
    productIds.length ? db.accommodation.findMany({ where: { productId: { in: productIds } }, select: { id: true } }) : [],
  ]);
  const accommodationIds = accommodations.map(({ id }) => id);
  const units = accommodationIds.length
    ? await db.accommodationUnit.findMany({ where: { accommodationId: { in: accommodationIds } }, select: { id: true } })
    : [];
  const unitIds = units.map(({ id }) => id);
  const [unitCount, ratePlans, bookings] = await Promise.all([
    Promise.resolve(units.length),
    unitIds.length ? db.ratePlan.findMany({ where: { unitId: { in: unitIds } }, select: { unitId: true } }) : [],
    unitIds.length ? db.stayBooking.findMany({ where: { unitId: { in: unitIds } }, select: { id: true } }) : [],
  ]);
  const bookingIds = bookings.map(({ id }) => id);
  const [blocks, attempts, refunds] = await Promise.all([
    unitIds.length ? db.availabilityBlock.count({ where: { unitId: { in: unitIds } } }) : 0,
    bookingIds.length ? db.stayPaymentAttempt.findMany({ where: { bookingId: { in: bookingIds } }, select: { id: true } }) : [],
    bookingIds.length ? db.refundRecord.count({ where: { bookingId: { in: bookingIds } } }) : 0,
  ]);
  const attemptIds = attempts.map(({ id }) => id);
  const unmatchedPayments = attemptIds.length
    ? await db.unmatchedPayment.count({ where: { attemptId: { in: attemptIds } } })
    : 0;
  const leftoverCount = users + stores + products.length + accommodations.length + unitCount
    + ratePlans.length + bookings.length + blocks + attempts.length + refunds + unmatchedPayments;
  process.stdout.write(`leftoverFixtureRowCount=${leftoverCount}\n`);
} catch (error) {
  const reason = error?.code || error?.name || "unknown error";
  process.stderr.write(`Could not complete the test-fixture cleanup check (${reason}).\n`);
  process.exitCode = 1;
} finally {
  await db.$disconnect().catch(() => {});
  await pool.end().catch(() => {});
}
