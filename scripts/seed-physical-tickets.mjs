import "dotenv/config";
import pg from "pg";
import { randomBytes } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

const { Pool } = pg;

function normalizedHost(connectionString) {
  const host = new URL(connectionString).hostname.toLowerCase();
  return host.replace(/-pooler(?=\.|$)/, "");
}

if (process.env.DB_ENV !== "dev") {
  throw new Error("Refusing to seed physical tickets unless DB_ENV=dev.");
}

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (!testDatabaseUrl) {
  throw new Error("Missing TEST_DATABASE_URL.");
}

const applicationUrls = [
  process.env.DATABASE_URL,
  process.env.DIRECT_URL,
].filter(Boolean);
for (const applicationUrl of applicationUrls) {
  if (normalizedHost(applicationUrl) === normalizedHost(testDatabaseUrl)) {
    throw new Error("TEST_DATABASE_URL matches an application database endpoint.");
  }
}

const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function shortCode() {
  let value = "";
  for (let index = 0; index < 8; index += 1) {
    value += alphabet[randomBytes(1)[0] % alphabet.length];
  }
  return `CGT-${value.slice(0, 4)}-${value.slice(4)}`;
}

const pool = new Pool({
  connectionString: testDatabaseUrl,
  ssl: testDatabaseUrl.includes("localhost") || testDatabaseUrl.includes("127.0.0.1")
    ? false
    : { rejectUnauthorized: true },
});
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

try {
  await prisma.$transaction(async (tx) => {
    const event = await tx.event.upsert({
      where: { slug: "physical-ticket-dev-event" },
      update: {
        title: "Campus Got Talent",
        description: "Disposable development fixture for the physical-ticket payment flow.",
        venue: "Forestry Grounds, University of Eldoret Main Campus",
        startsAt: new Date("2027-01-30T09:30:00.000Z"),
        status: "PUBLISHED",
        ticketingEnabled: true,
      },
      create: {
        title: "Campus Got Talent",
        slug: "physical-ticket-dev-event",
        description: "Disposable development fixture for the physical-ticket payment flow.",
        venue: "Forestry Grounds, University of Eldoret Main Campus",
        startsAt: new Date("2027-01-30T09:30:00.000Z"),
        status: "PUBLISHED",
        ticketingEnabled: true,
      },
      select: { id: true },
    });

    const users = await tx.user.findMany({ take: 1, select: { id: true } });
    if (!users.length) throw new Error("The test database needs at least one User row to act as batch creator.");

    for (const [index, tierSpec] of [
      ["Student", 200],
      ["Regular", 300],
      ["VIP", 1000],
    ].entries()) {
      const tier = await tx.eventTicketTier.upsert({
        where: { id: `physical-ticket-dev-${tierSpec[0].toLowerCase()}` },
        update: {
          eventId: event.id,
          name: tierSpec[0],
          price: tierSpec[1],
          isActive: true,
          capacity: 10,
        },
        create: {
          id: `physical-ticket-dev-${tierSpec[0].toLowerCase()}`,
          eventId: event.id,
          name: tierSpec[0],
          price: tierSpec[1],
          capacity: 10,
          isActive: true,
        },
      });

      const existing = await tx.ticketBatch.findFirst({
        where: { eventId: event.id, tierId: tier.id, label: "Physical-ticket dev seed" },
        select: { id: true },
      });
      if (existing) continue;

      const batch = await tx.ticketBatch.create({
        data: {
          eventId: event.id,
          tierId: tier.id,
          createdById: users[0].id,
          requestId: `physical-ticket-dev-${tier.id}-${Date.now()}`,
          quantity: 10,
          tierPriceKes: tierSpec[1],
          batchNumber: index + 1,
          label: "Physical-ticket dev seed",
          status: "READY",
          readyAt: new Date(),
        },
        select: { id: true },
      });

      const codes = new Set();
      while (codes.size < 10) codes.add(shortCode());
      await tx.ticket.createMany({
        data: [...codes].map((code) => ({
          eventId: event.id,
          tierId: tier.id,
          physicalBatchId: batch.id,
          ticketCode: randomBytes(12).toString("hex").toUpperCase(),
          shortCode: code,
          paymentStatus: "UNPAID",
          price: tierSpec[1],
          status: "ACTIVE",
          qrCode: "",
        })),
      });
    }
  });

  console.log("Physical-ticket development fixture seeded.");
} catch (error) {
  const code = typeof error?.code === "string" ? error.code : "UNKNOWN";
  console.error(`Failed to seed the physical-ticket development fixture (${code}).`);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
  await pool.end();
}
