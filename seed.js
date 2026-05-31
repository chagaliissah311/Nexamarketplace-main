import prisma from "./lib/prisma.js";
import { 
  dummyStoreData, 
  dummyUserData, 
  dummyRatingsData, 
  productDummyData,
  storesDummyData,
  orderDummyData,
  addressDummyData,
  couponDummyData
} from "./assets/assets.js";

async function seed() {
  try {
    console.log("Starting database seeding...");
    
    // Clear existing data (in correct order due to foreign key constraints)
    await prisma.orderItem.deleteMany({});
    await prisma.order.deleteMany({});
    await prisma.rating.deleteMany({});
    await prisma.product.deleteMany({});
    await prisma.store.deleteMany({});
    await prisma.user.deleteMany({});
    await prisma.coupon.deleteMany({});
    await prisma.address.deleteMany({});
    
    console.log("Cleared existing data");
    
    // Seed users
    const user1 = await prisma.user.create({
      data: dummyUserData
    });
    console.log(`Created user: ${user1.name}`);
    
    const adminUser = await prisma.user.create({
      data: {
        id: "user_31dOriXqC4TATvc0brIhlYbwwc5",
        name: "NexaAdmin",
        email: "admin@nexa.co.ke",
        image: "/gs_logo.jpg" // This would normally be the actual image path
      }
    });
    console.log(`Created admin user: ${adminUser.name}`);
    
    // Seed stores
    const store1 = await prisma.store.create({
      data: dummyStoreData
    });
    console.log(`Created store: ${store1.name}`);
    
    const store2 = await prisma.store.create({
      data: storesDummyData[0] // Eldoret Dance Syndicate
    });
    console.log(`Created store: ${store2.name}`);
    
    const store3 = await prisma.store.create({
      data: storesDummyData[1] // Nexa Marketplace Entertainment Services (again)
    });
    console.log(`Created store: ${store3.name}`);
    
    // Seed products
    for (const productData of productDummyData) {
      // Convert the dummy data format to match Prisma schema
      const product = await prisma.product.create({
        data: {
          id: productData.id,
          name: productData.name,
          description: productData.description,
          mrp: productData.mrp,
          price: productData.price,
          images: productData.images, // Note: These are imported images, need to handle properly
          category: productData.category,
          subCategory: productData.genre || "",
          type: productData.type || "DIGITAL_DOWNLOAD",
          isAvailable: productData.isAvailable !== undefined ? productData.isAvailable : true,
          eventDate: productData.eventDate ? new Date(productData.eventDate) : null,
          maxCapacity: productData.maxCapacity,
          downloadUrl: productData.downloadUrl,
          storeId: productData.storeId || store1.id, // Default to first store
        }
      });
      console.log(`Created product: ${product.name}`);
      
      // Seed ratings for this product
      const productRatings = dummyRatingsData.filter(rating => rating.productId === product.id);
      for (const ratingData of productRatings) {
        await prisma.rating.create({
          data: {
            id: ratingData.id,
            rating: ratingData.rating,
            review: ratingData.review,
            userId: ratingData.userId || user1.id, // Default to first user
            productId: product.id,
            orderId: ratingData.orderId || `order_${Math.floor(Math.random() * 1000)}`, // Fake order ID
          }
        });
      }
      console.log(`Added ${productRatings.length} ratings for product: ${product.name}`);
    }
    
    // Seed additional stores from storesDummyData
    for (const storeData of storesDummyData) {
      await prisma.store.create({
        data: storeData
      });
      console.log(`Created store: ${storeData.name}`);
    }
    
    // Seed orders
    for (const orderData of orderDummyData) {
      await prisma.order.create({
        data: orderData
      });
      console.log(`Created order: ${orderData.id}`);
    }
    
    // Seed address
    await prisma.address.create({
      data: addressDummyData
    });
    console.log(`Created address: ${addressDummyData.name}`);
    
    // Seed coupons
    for (const couponData of couponDummyData) {
      await prisma.coupon.create({
        data: couponData
      });
      console.log(`Created coupon: ${couponData.code}`);
    }
    
    console.log("Database seeding completed successfully!");
  } catch (error) {
    console.error("Error seeding database:", error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

seed();