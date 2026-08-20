import prisma from "./lib/prisma.js";
import logger from "./lib/logger.js";

async function main() {
  const stuck = await prisma.vote.findMany({
    where: { paymentStatus: "PROCESSING" },
    include: { option: true },
    orderBy: { createdAt: "desc" },
    take: 10,
  });

  console.log(`\n📊 Found ${stuck.length} votes stuck in PROCESSING:\n`);

  if (stuck.length === 0) {
    console.log("✅ No stuck votes found!");
    return;
  }

  stuck.forEach((vote, idx) => {
    const now = new Date();
    const age = Math.round((now - vote.createdAt) / 1000 / 60); // minutes
    const expires = vote.paymentExpiresAt;
    const isExpired = expires < now ? "❌ EXPIRED" : "⏰ Valid";

    console.log(`\n[${idx + 1}] Vote ID: ${vote.id}`);
    console.log(`    Option: ${vote.option?.name || "Unknown"}`);
    console.log(`    Phone: ${vote.phoneNumber}`);
    console.log(`    Amount: KES ${vote.totalPrice / 100} (${vote.voteCount} votes)`);
    console.log(`    Checkout ID: ${vote.checkoutRequestId || "❌ NOT SET"}`);
    console.log(`    Age: ${age} minutes ${isExpired}`);
    console.log(`    Created: ${vote.createdAt.toISOString()}`);
    console.log(`    Expires: ${expires.toISOString()}`);
  });

  await prisma.$disconnect();
}

main().catch(console.error);
