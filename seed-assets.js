// Simplified assets data for seeding - avoids image import issues
const gs_logo = "";
const upload_area = "";
const hero_model_img3 = "";
const IMG_1065_jpg = "";
const IMG_1115_jpg = "";
const dance_img1 = "";
const dance_img2 = "";
const dance_img3 = "";
const vocal_img1 = "";
const vocal_img2 = "";
const vocal_img3 = "";
const Document_folder = "";
const theatre_img = "";
const service_img1 = "";
const service_img2 = "";
const service_img3 = "";
const service_img4 = "";
const service_img5 = "";
const service_img6 = "";
const service_img7 = "";
const service_img8 = "";
const service_img9 = "";
const service_img10 = "";
const service_img11 = "";
const service_img12 = "";

// Export the same structure as assets.js
export const assets = {
    upload_area,  IMG_1065_jpg, IMG_1115_jpg, dance_img1, dance_img2, dance_img3, theatre_img, service_img1, service_img2, service_img3, service_img4, service_img5, service_img6, service_img7, service_img8, service_img9, service_img10, service_img11, service_img12,
    gs_logo, hero_model_img3, vocal_img1, vocal_img2, vocal_img3,
    Document_folder,
    
    // Lucide icons - these should work fine
    ShieldCheckIcon: null,
    ZapIcon: null,
    HeadphonesIcon: null
};

export const categories = [
    "DRAMA_AND_THEATER",
    "MUSIC",
    "DANCE",
    "FILM_AND_MEDIA",
    "LIVE_ENTERTAINMENT",
    "COACHING_AND_MASTERCLASSES"
];

export const dummyRatingsData = [
  { 
    id: "rat_1", 
    rating: 5, 
    review: "The choreography team delivered an exceptional modern dance routine for our national festival project. Very professional and creative handling of staging and expressions.", 
    userId: "user_kristin_watson", 
    productId: "prod_1", 
    createdAt: new Date('Sat Jul 19 2025 14:51:25 GMT'),
    updatedAt: new Date('Sat Jul 19 2025 14:51:25 GMT'),
    orderId: "order_1" 
  },
  { 
    id: "rat_2", 
    rating: 5, 
    review: "Stunning performance execution! The script adaptation for the solo verse was highly engaging and kept the festival crowd locked in.", 
    userId: "user_jenny_wilson", 
    productId: "prod_2", 
    createdAt: new Date('Sat Jul 19 2025 14:51:25 GMT'),
    updatedAt: new Date('Sat Jul 19 2025 14:51:25 GMT'),
    orderId: "order_2" 
  },
  { 
    id: "rat_3", 
    rating: 5, 
    review: "The scriptwriting for our cultural theater display was sharp, timely, and balanced perfectly within the strict competitive running limits.", 
    userId: "user_bessie_cooper", 
    productId: "prod_3", 
    createdAt: new Date('Sat Jul 19 2025 14:51:25 GMT'),
    updatedAt: new Date('Sat Jul 19 2025 14:51:25 GMT'),
    orderId: "order_3" 
  },
  { 
    id: "rat_4", 
    rating: 5, 
    review: "Excellent live musical performance tracking! High-quality stage coordination and beautiful arrangements.", 
    userId: "user_kristin_watson", 
    productId: "prod_4", 
    createdAt: new Date('Sat Jul 19 2025 14:51:25 GMT'),
    updatedAt: new Date('Sat Jul 19 2025 14:51:25 GMT'),
    orderId: "order_4" 
  },
  { 
    id: "rat_5", 
    rating: 5, 
    review: "The modern dance arrangement captured our theme perfectly. Delivery of routine scripts and synopses was clear and well paced.", 
    userId: "user_jenny_wilson", 
    productId: "prod_5", 
    createdAt: new Date('Sat Jul 19 2025 14:51:25 GMT'),
    updatedAt: new Date('Sat Jul 19 2025 14:51:25 GMT'),
    orderId: "order_5" 
  },
  { 
    id: "rat_6", 
    rating: 5, 
    review: "Incredible artistic energy. This crew redefined our cultural theater play project. Highly recommended service providers!", 
    userId: "user_bessie_cooper", 
    productId: "prod_6", 
    createdAt: new Date('Sat Jul 19 2025 14:51:25 GMT'),
    updatedAt: new Date('Sat Jul 19 2025 14:51:25 GMT'),
    orderId: "order_6" 
  }
];

// Export other dummy data with empty string images (to match DB schema)
export const dummyUserData = {
    id: "user_31dQbH27HVtovbs13X2cmqefddM",
    name: "Nexa User",
    email: "user@nexa.co.ke",
    image: "", // gs_logo would be empty string to match NOT NULL constraint
    cart: {}
};

export const dummyStoreData = {
    id: "store_1",
    userId: "user_31dQbH27HVtovbs13X2cmqefddM", // Match the first user created
    name: "Nexa Marketplace Entertainment Services",
    description: "Welcome to Nexa Marketplace Entertainment Services — your premium digital creative hub for sourcing expert choreographers, vocalists, scriptwriters, directors, and multimedia producers for national festivals, corporate events, and live staging.",
    username: "nexamarketplace",
    address: "Nexa Hub, 2nd Floor, Creative Arts Block, Eldoret, Kenya",
    status: "approved",
    isActive: true,
    logo: "", // gs_logo would be empty string
    email: "entertainment@nexa.co.ke",
    contact: "+254 712 345 678",
    // Note: user relation would need to be handled separately
};

export const storesDummyData = [
    {
        id: "store_2",
        userId: "user_dance_syndicate",
        name: "Eldoret Dance Syndicate",
        description: "Premier dance choreography company based in Eldoret, specializing in traditional and contemporary African dance styles for festivals, competitions, and cultural events.",
        username: "eldoret_dance",
        address: "Eldoret Cultural Centre, Moi Avenue, Eldoret, Kenya",
        status: "pending",
        isActive: false,
        logo: "", // Would be a dance-related image
        email: "info@eldoretdance.co.ke",
        contact: "+254 722 123 456",
        createdAt: "2025-09-05T10:30:00.000Z",
        updatedAt: "2025-09-05T10:30:00.000Z"
    },
    {
        id: "store_3",
        userId: "user_31dOriXqC4TATvc0brIhlYbwwc5",
        name: "Nexa Marketplace Entertainment Services",
        description: "Welcome to Nexa Marketplace Entertainment Services — your premium digital creative hub for sourcing expert choreographers, vocalists, scriptwriters, directors, and multimedia producers for national festivals, corporate events, and live staging.",
        username: "nexamarketplace_services", // Changed to make it unique
        address: "Nexa Hub, 2nd Floor, Creative Arts Block, Eldoret, Kenya",
        status: "pending",
        isActive: false,
        logo: "", // gs_logo would be empty string
        email: "entertainment@nexa.co.ke",
        contact: "+254 712 345 678",
        createdAt: "2025-09-04T09:04:16.189Z",
        updatedAt: "2026-05-29T15:00:00.000Z"
    }
];

export const productDummyData = [
    {
        id: "prod_1",
        name: "Full-Crew Modern Dance Choreography",
        description: "Professional high-energy choreography tailored for competitive arts festivals, national celebrations, and group musical stages. This premium package offers up to 10 minutes of fully synchronized routines with complete stage positioning charts, performance notes, and specialized music-track edits.",
        mrp: 20000,
        price: 16000,
        images: ["", "", ""], // dance_img1, dance_img2, dance_img3 would be empty strings
        category: "DANCE",
        subCategory: "Modern Dance",
        type: "DIGITAL_DOWNLOAD",
        isAvailable: true,
        eventDate: null,
        maxCapacity: null,
        downloadUrl: null,
        // storeId: "seller_1", // Will be set in seed.js to match actual store IDs
        // Note: store and rating relations would need to be handled separately
    },
    {
        id: "prod_2",
        name: "Afro-Pop Vocalist Live Performance",
        description: "Captivating live music performances and vocal sets suitable for festivals and concerts. Includes granular arrangements and multi-lingual options.",
        mrp: 18000,
        price: 14400,
        images: ["", "", ""], // service_img1, service_img2, service_img3 would be empty strings
        category: "MUSIC",
        subCategory: "Afro-Pop",
        type: "DIGITAL_DOWNLOAD",
        isAvailable: true,
        eventDate: null,
        maxCapacity: null,
        downloadUrl: null,
        // storeId: "seller_1", // Will be set in seed.js to match actual store IDs
        // Note: store and rating relations would need to be handled separately
    },
    {
        id: "prod_3",
        name: "Cinematic Video Production Package",
        description: "Professional video production services including concept development, filming, editing, and post-production for commercials, documentaries, and event coverage.",
        mrp: 25000,
        price: 20000,
        images: ["", "", ""], // service_img4, service_img5, service_img6 would be empty strings
        category: "FILM_AND_MEDIA",
        subCategory: "Documentary",
        type: "DIGITAL_DOWNLOAD",
        isAvailable: true,
        eventDate: null,
        maxCapacity: null,
        downloadUrl: null,
        // storeId: "seller_1", // Will be set in seed.js to match actual store IDs
        // Note: store and rating relations would need to be handled separately
    },
    {
        id: "prod_4",
        name: "Live Band Performance Package",
        description: "Professional live band performances for weddings, corporate events, and festivals. Includes sound engineering, lighting, and stage setup.",
        mrp: 30000,
        price: 24000,
        images: ["", "", ""], // service_img7, service_img8, service_img9 would be empty strings
        category: "LIVE_ENTERTAINMENT",
        subCategory: "Live Band",
        type: "DIGITAL_DOWNLOAD",
        isAvailable: true,
        eventDate: null,
        maxCapacity: null,
        downloadUrl: null,
        // storeId: "seller_1", // Will be set in seed.js to match actual store IDs
        // Note: store and rating relations would need to be handled separately
    },
    {
        id: "prod_5",
        name: "Theatrical Lighting Design",
        description: "Professional lighting design services for theater productions, concerts, and events. Includes lighting plots, cue sheets, and equipment specifications.",
        mrp: 15000,
        price: 12000,
        images: ["", "", ""], // service_img10, service_img11, service_img12 would be empty strings
        category: "LIVE_ENTERTAINMENT",
        subCategory: "Lighting Design",
        type: "DIGITAL_DOWNLOAD",
        isAvailable: true,
        eventDate: null,
        maxCapacity: null,
        downloadUrl: null,
        // storeId: "seller_1", // Will be set in seed.js to match actual store IDs
        // Note: store and rating relations would need to be handled separately
    }
];

export const orderDummyData = [
    {
        id: "order_1",
        userId: "user_31dQbH27HVtovbs13X2cmqefddM",
        // Note: user relation would need to be handled
        status: "ORDER_PLACED",
        isPaid: false,
        paymentMethod: "STRIPE",
        createdAt: "2025-08-22T08:22:16.189Z",
        updatedAt: "2025-08-22T08:22:44.273Z"
    },
    {
        id: "order_2", 
        userId: "user_31dQbH27HVtovbs13X2cmqefddM",
        // Note: user relation would need to be handled
        status: "ORDER_PLACED",
        isPaid: false,
        paymentMethod: "STRIPE",
        createdAt: "2025-08-22T08:34:15.155Z",
        updatedAt: "2025-08-22T08:34:45.155Z"
    }
];

export const addressDummyData = {
    id: "address_1",
    // Note: user relation would need to be handled
    label: "Home",
    address: "123 Main Street",
    city: "Nairobi",
    state: "Nairobi County",
    postalCode: "00100",
    country: "Kenya",
    phone: "+254 700 000 000",
    isDefault: true,
    createdAt: "2025-08-22T08:22:16.189Z",
    updatedAt: "2025-08-22T08:22:44.273Z"
};

export const couponDummyData = [
    { 
      code: "NEXA20", 
      description: "20% Off for New Producers", 
      discount: 20, 
      forNewUser: true, 
      forMember: false, 
      isPublic: false, 
      expiresAt: "2026-12-31T00.000Z", 
      createdAt: "2025-08-22T08:35:31.183Z" 
    },
    { 
      code: "FESTIVAL10", 
      description: "10% Off Strategy Audits", 
      discount: 10, 
      forNewUser: true, 
      forMember: false, 
      isPublic: false, 
      expiresAt: "2026-12-31T00.000Z", 
      createdAt: "2025-08-22T08:35:50.653Z" 
    },
    { 
      code: "CREATIVE20", 
      description: "20% Off Script Writing", 
      discount: 20, 
      forNewUser: false, 
      forMember: false, 
      isPublic: false, 
      expiresAt: "2026-12-31T00.000Z", 
      createdAt: "2025-08-22T08:42:00.811Z" 
    },
    { 
      code: "TALENT10", 
      description: "10% Off All Booking Packs", 
      discount: 10, 
      forNewUser: false, 
      forMember: false, 
      isPublic: false, 
      expiresAt: "2026-12-31T00.000Z", 
      createdAt: "2025-08-22T08:42:21.279Z" 
    }
];