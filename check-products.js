import prisma from "./lib/prisma.js";
import logger from "./lib/logger.js";

async function check() {
  try {
    logger.info("Checking products...");
    
    // Check all products
    const allProducts = await prisma.product.findMany();
    logger.info({ count: allProducts.length }, "Total products");
    
    // Check IN_PERSON_SESSION products
    const inPersonProducts = await prisma.product.findMany({
      where: {
        type: "IN_PERSON_SESSION"
      }
    });
    logger.info({ count: inPersonProducts.length }, "IN_PERSON_SESSION products");
    
    if (allProducts.length > 0) {
      logger.info({ first: allProducts[0] }, "First product");
    }
    
    if (inPersonProducts.length > 0) {
      logger.info({ first: inPersonProducts[0] }, "First IN_PERSON_SESSION product");
    }
  } catch (error) {
    logger.error({ err: error }, "Product check failed");
  } finally {
    await prisma.$disconnect();
  }
}

check();