import prisma from "./lib/prisma.js";

async function check() {
  try {
    console.log("Checking database state...");
    
    try {
      const userCount = await prisma.user.count();
      console.log(`Users: ${userCount}`);
    } catch (e) {
      console.log("Users table error:", e.message);
    }
    
    try {
      const storeCount = await prisma.store.count();
      console.log(`Stores: ${storeCount}`);
    } catch (e) {
      console.log("Stores table error:", e.message);
    }
    
    try {
      const productCount = await prisma.product.count();
      console.log(`Products: ${productCount}`);
    } catch (e) {
      console.log("Products table error:", e.message);
    }
    
  } catch (error) {
    console.error("Error:", error);
  } finally {
    await prisma.$disconnect();
  }
}

check();