import prisma from "../lib/prisma.js";

async function main() {
  const adminEmail = process.env.ADMIN_EMAIL || "chagaliissah311@gmail.com";
  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      name: "Admin",
      email: adminEmail,
      role: "ADMIN",
    },
  });
  console.log("Admin user seeded");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

