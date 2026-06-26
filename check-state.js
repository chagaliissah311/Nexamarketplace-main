import prisma from "./lib/prisma.js";
import logger from "./lib/logger.js";

async function check() {
  try {
    logger.info("Checking database state...");
    
    try {
      const userCount = await prisma.user.count();
      logger.info({ users: userCount }, "User count");
    } catch (e) {
      logger.warn({ err: e }, "Users table check failed");
    }
    
    try {
      const storeCount = await prisma.store.count();
      logger.info({ stores: storeCount }, "Store count");
    } catch (e) {
      logger.warn({ err: e }, "Stores table check failed");
    }
    
    try {
      const productCount = await prisma.product.count();
      logger.info({ products: productCount }, "Product count");
    } catch (e) {
      logger.warn({ err: e }, "Products table check failed");
    }
    
  } catch (error) {
    logger.error({ err: error }, "State check failed");
  } finally {
    await prisma.$disconnect();
  }
}

check();