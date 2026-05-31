import prisma from "./lib/prisma.js";

async function check() {
  try {
    console.log("Checking products...");
    
    // Check all products
    const allProducts = await prisma.product.findMany();
    console.log(`Total products: ${allProducts.length}`);
    
    // Check IN_PERSON_SESSION products
    const inPersonProducts = await prisma.product.findMany({
      where: {
        type: "IN_PERSON_SESSION"
      }
    });
    console.log(`IN_PERSON_SESSION products: ${inPersonProducts.length}`);
    
    if (allProducts.length > 0) {
      console.log("\nFirst product:");
      console.log(JSON.stringify(allProducts[0], null, 2));
    }
    
    if (inPersonProducts.length > 0) {
      console.log("\nFirst IN_PERSON_SESSION product:");
      console.log(JSON.stringify(inPersonProducts[0], null, 2));
    }
  } catch (error) {
    console.error("Error:", error);
  } finally {
    await prisma.$disconnect();
  }
}

check();