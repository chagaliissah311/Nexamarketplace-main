const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

async function main() {
  await prisma.user.create({
    data: {
      name: "Admin User",
      email: "chagaliissah311@gmail.com", // must match your Clerk email
      role: "ADMIN",
    },
  });
}

main()
  .then(() => {
    console.log("✅ Admin user seeded.");
  })
  .catch((e) => {
    console.error("❌ Seeding failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
