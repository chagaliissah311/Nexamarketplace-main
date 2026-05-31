import prisma from "./lib/prisma.js";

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
      data: {
        id: "user_31dQbH27HVtovbs13X2cmqefddM",
        name: "Nexa User",
        email: "user@nexa.co.ke",
        image: "/gs_logo.jpg"
      }
    });
    console.log(`Created user: ${user1.name}`);
    
    const adminUser = await prisma.user.create({
      data: {
        id: "user_31dOriXqC4TATvc0brIhlYbwwc5",
        name: "NexaAdmin",
        email: "admin@nexa.co.ke",
        image: "/gs_logo.jpg"
      }
    });
    console.log(`Created admin user: ${adminUser.name}`);
    
    // Seed stores
    const store1 = await prisma.store.create({
      data: {
        id: "store_1",
        userId: "user_31dOriXqC4TATvc0brIhlYbwwc5",
        name: "Nexa Marketplace Entertainment Services",
        description: "Welcome to Nexa Marketplace Entertainment Services — your premium digital creative hub for sourcing expert choreographers, vocalists, scriptwriters, directors, and multimedia producers for national festivals, corporate events, and live staging.",
        username: "nexamarketplace",
        address: "Nexa Hub, 2nd Floor, Creative Arts Block, Eldoret, Kenya",
        status: "approved",
        isActive: true,
        logo: "/happy_store.webp",
        email: "entertainment@nexa.co.ke",
        contact: "+254 712 345 678",
        createdAt: new Date("2025-09-04T09:04:16.189Z"),
        updatedAt: new Date("2026-05-29T15:00:00.000Z")
      }
    });
    console.log(`Created store: ${store1.name}`);
    
    // Seed a few sample products, focusing on IN_PERSON_SESSION for TicketSalesTracker
    const sampleProducts = [
      {
        id: "prod_1",
        name: "Full-Crew Modern Dance Choreography",
        description: "Professional high-energy choreography tailored for competitive arts festivals, national celebrations, and group musical stages. This premium package offers up to 10 minutes of fully synchronized routines with complete stage positioning charts, performance notes, and specialized music-track edits.",
        mrp: 20000,
        price: 16000,
        images: ["https://ik.imagekit.io/nexamarketplace/products/images/dance_img1.jpeg", "https://ik.imagekit.io/nexamarketplace/products/images/dance_img2.jpeg", "https://ik.imagekit.io/nexamarketplace/products/images/dance_img3.jpeg"],
        category: "DANCE",
        genre: "Modern Dance",
        storeId: store1.id,
        inStock: true,
        type: "DIGITAL_DOWNLOAD",
        createdAt: new Date("Sat Jul 29 2025 14:51:25 GMT"),
        updatedAt: new Date("Sat Jul 29 2025 14:51:25 GMT")
      },
      {
        id: "prod_2",
        name: "Afro-Pop Vocalist Live Performance",
        description: "Captivating live music performances and vocal sets suitable for festivals and concerts. Includes granular arrangements and multi-lingual options.",
        mrp: 30000,
        price: 25000,
        images: ["https://ik.imagekit.io/nexamarketplace/products/images/vocal_img1.jpeg", "https://ik.imagekit.io/nexamarketplace/products/images/vocal_img2.jpeg", "https://ik.imagekit.io/nexamarketplace/products/images/vocal_img3.jpeg"],
        category: "MUSIC",
        genre: "Afro-Pop / Live Vocal",
        storeId: store1.id,
        inStock: true,
        type: "DIGITAL_DOWNLOAD",
        createdAt: new Date("Sat Jul 28 2025 14:51:25 GMT"),
        updatedAt: new Date("Sat Jul 28 2025 14:51:25 GMT")
      },
      {
        id: "prod_3",
        name: "National Festival Solo Verse Scripting",
        description: "Custom creative scripts and dramatic elocution layouts matching regulatory themes. Engineered carefully for powerful delivery in individual voice categories.",
        mrp: 8000,
        price: 6000,
        images: ["https://ik.imagekit.io/nexamarketplace/products/images/Document_folder.jpg"],
        category: "DRAMA_AND_THEATER",
        genre: "Solo Verse",
        storeId: store1.id,
        inStock: true,
        type: "DIGITAL_DOWNLOAD",
        createdAt: new Date("Sat Jul 27 2025 14:51:25 GMT"),
        updatedAt: new Date("Sat Jul 27 2025 14:51:25 GMT")
      },
      {
        id: "prod_4",
        name: "Theatrical Production Script & Synopsis",
        description: "A comprehensive, multi-act script package for competitive drama categories. Delivers original, engaging narratives alongside deep-dive structural synopses.",
        mrp: 18000,
        price: 12000,
        images: ["https://ik.imagekit.io/nexamarketplace/products/images/theatre_img.jpeg"],
        category: "DRAMA_AND_THEATER",
        genre: "Theatre Play",
        storeId: store1.id,
        inStock: true,
        type: "DIGITAL_DOWNLOAD",
        createdAt: new Date("Sat Jul 26 2025 14:51:25 GMT"),
        updatedAt: new Date("Sat Jul 26 2025 14:51:25 GMT")
      },
      {
        id: "prod_5",
        name: "Contemporary Fusion Staging Design",
        description: "Bespoke contemporary dance routine blueprint incorporating structural themes, unique tracking patterns, and high emotional resonance setups.",
        mrp: 22000,
        price: 18000,
        images: ["https://ik.imagekit.io/nexamarketplace/products/images/service_img1.jpeg"],
        category: "DANCE",
        genre: "Contemporary Dance",
        storeId: store1.id,
        inStock: true,
        type: "DIGITAL_DOWNLOAD",
        createdAt: new Date("Sat Jul 25 2025 14:51:25 GMT"),
        updatedAt: new Date("Sat Jul 25 2025 14:51:25 GMT")
      },
      {
        id: "prod_6",
        name: "Full-Length Stage Play Casting & Directing Package",
        description: "Complete professional casting alignment, script breakdown direction guidelines, and direct talent onboarding options for massive public exhibitions.",
        mrp: 45000,
        price: 35000,
        images: ["https://ik.imagekit.io/nexamarketplace/products/images/service_img2.jpeg"],
        category: "DRAMA_AND_THEATER",
        genre: "Stage Play",
        storeId: store1.id,
        inStock: true,
        type: "DIGITAL_DOWNLOAD",
        createdAt: new Date("Sat Jul 25 2025 14:51:25 GMT"),
        updatedAt: new Date("Sat Jul 25 2025 14:51:25 GMT")
      },
      {
        id: "prod_17", // This is the IN_PERSON_SESSION product from dummy data
        name: "Hamlet - Opening Night Performance",
        description: "Experience Shakespeare's timeless tragedy live on stage. This opening night performance features acclaimed actors in the lead roles, with stunning set design and costume work. Perfect for theatre enthusiasts and first-time attendees alike.",
        mrp: 2500,
        price: 2000,
        images: ["https://ik.imagekit.io/nexamarketplace/products/images/theatre_img.jpeg"],
        category: "DRAMA_AND_THEATER",
        genre: "Theatre Performance",
        storeId: store1.id,
        inStock: true,
        type: "IN_PERSON_SESSION",
        isAvailable: true,
        eventDate: new Date("2026-06-15T19:30:00.000Z"),
        maxCapacity: 150,
        ticketsSold: 23,
        downloadUrl: null,
        createdAt: new Date("Sat Jul 14 2025 14:51:25 GMT"),
        updatedAt: new Date("Sat Jul 14 2025 14:51:25 GMT")
      }
    ];
    
    for (const productData of sampleProducts) {
      const product = await prisma.product.create({
        data: productData
      });
      console.log(`Created product: ${product.name} (Type: ${product.type})`);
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