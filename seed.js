const prismaModule = require("./lib/prisma.js");
const prisma = prismaModule.default;
console.log("Prisma client loaded successfully");
const { 
  dummyStoreData, 
  dummyUserData, 
  productDummyData,
  storesDummyData,
  orderDummyData,
  addressDummyData,
  couponDummyData
} = require("./seed-assets.js");
console.log("dummyUserData:", JSON.stringify(dummyUserData, null, 2));
console.log("dummyUserData.image:", dummyUserData.image);
console.log("typeof dummyUserData.image:", typeof dummyUserData.image);
const { dummyRatingsData } = require("./rating-seed-data.js");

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
    // await prisma.address.deleteMany({}); // Address model doesn't exist
    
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
        image: "" // Empty string to match NOT NULL constraint
      }
    });
    console.log(`Created admin user: ${adminUser.name}`);

    const user2 = await prisma.user.create({
      data: {
        id: "user_dance_syndicate",
        name: "Eldoret Dance Syndicate Owner",
        email: "dance@eldoret.co.ke",
        image: "" // Empty string to match NOT NULL constraint
      }
    });
    console.log(`Created user: ${user2.name}`);
    
    // Seed stores
    const store1 = await prisma.store.create({
      data: {
        ...dummyStoreData,
        userId: user1.id // Assign to first user (Nexa User)
      }
    });
    console.log(`Created store: ${store1.name}`);

    const store2 = await prisma.store.create({
      data: {
        ...storesDummyData[0],
        userId: user2.id // Assign to second user (Dance Syndicate Owner)
      }
    });
    console.log(`Created store: ${store2.name}`);

    const store3 = await prisma.store.create({
      data: {
        ...storesDummyData[1],
        userId: adminUser.id // Assign to admin user (NexaAdmin)
      }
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
          // Find or create user for this rating
          let ratingUser = await prisma.user.findUnique({
            where: { id: ratingData.userId }
          });
          
          // If user doesn't exist, create them with reasonable defaults
          if (!ratingUser) {
            const nameParts = ratingData.userId.split('_').slice(1); // Remove 'user' prefix
            const name = nameParts.map(part => 
              part.charAt(0).toUpperCase() + part.slice(1).toLowerCase()
            ).join(' ');
            
            ratingUser = await prisma.user.create({
              data: {
                id: ratingData.userId,
                name: name,
                email: `${ratingData.userId.toLowerCase()}@nexa.co.ke`,
                image: null, // No image available
              }
            });
          }
          
          await prisma.rating.create({
            data: {
              id: ratingData.id,
              rating: ratingData.rating, // Already an int in our seed data
              review: ratingData.review,
              userId: ratingUser.id,
              productId: product.id,
              orderId: ratingData.orderId,
              createdAt: ratingData.createdAt,
              updatedAt: ratingData.updatedAt,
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
    
    // Seed address - SKIPPED: Address model doesn't exist in schema
    // await prisma.address.create({
    //   data: addressDummyData
    // });
    // console.log(`Created address: ${addressDummyData.name}`);
    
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