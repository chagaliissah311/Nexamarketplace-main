import gs_logo from "./gs_logo.jpg"
// happy_store is now in public directory: /happy_store.webp
import upload_area from "./upload_area.svg"
import hero_model_img3 from "./hero_model_img3.png"
import Dj_Sutai_img from "./Dj_Sutai_img.jpeg"
import Live_music_img from "./Live_music_img.jpeg"
import gavanor_img from "./gavanor_img.jpeg"
import { ShieldCheckIcon, ZapIcon, HeadphonesIcon } from 'lucide-react';
import IMG_1065_jpg from "./IMG_1065_JPG.jpeg"
import IMG_1115_jpg from "./IMG_1115_JPG.jpeg"
import dance_img1 from "./dance_img1.jpeg"
import dance_img2 from "./dance_img2.jpeg"
import dance_img3 from "./dance_img3.jpeg"
import vocal_img1 from "./vocal_img1.jpeg"
import vocal_img2 from "./vocal_img2.jpeg"
import vocal_img3 from "./vocal_img3.jpeg"
import Document_folder from "./Document_folder.jpg"
import theatre_img from "./theatre_img.jpeg"
import service_img1 from "./service_img1.jpeg" 
import service_img2 from "./service_img2.jpeg"
import service_img3 from "./service_img3.jpeg"
import service_img4 from "./service_img4.jpeg"
import service_img5 from "./service_img5.jpeg"
import service_img6 from "./service_img6.jpeg"
import service_img7 from "./service_img7.jpeg"
import service_img8 from "./service_img8.jpeg"
import service_img9 from "./service_img9.jpeg"
import service_img10 from "./service_img10.jpeg"
import service_img11 from "./service_img11.jpeg"
import service_img12 from "./service_img12.jpeg"
import agriculture1 from "./agriculture1.jpeg"
import agriculture2 from "./agriculture2.jpeg"
import school1 from "./school1.jpeg"
import school2 from "./school2.jpeg"
import school3 from "./school3.jpeg"
import community1 from "./community1.jpeg"
import community2 from "./community2.jpeg"
import community3 from "./community3.jpeg"
import choral_verse_img from "./choral_verse_img.jpeg"
import solo_verse_img from "./solo_verse_img.jpeg"
import comedy_img from "./comedy_img.jpeg"
import contemporary_img from "./contemporary_img.jpeg"
import cultural_creative_img from "./cultural_creative_img.jpeg"
import monologue_img from "./monologue_img.jpeg"
import play_img from "./play_img.jpeg"
import stage_play_img from "./stage_play_img.jpeg"
import NEXA_LOGO from "./NEXA_LOGO.png"


export const assets = {
    upload_area,  IMG_1065_jpg, IMG_1115_jpg,dance_img1, dance_img2, dance_img3,theatre_img,service_img1, service_img2, service_img3, service_img4, service_img5, service_img6, service_img7, service_img8, service_img9, service_img10, service_img11, service_img12,
 gs_logo, hero_model_img3,vocal_img1, vocal_img2, vocal_img3,
    Document_folder,Dj_Sutai_img, Live_music_img,gavanor_img,
    choral_verse_img, solo_verse_img, comedy_img, contemporary_img, cultural_creative_img, monologue_img, play_img, stage_play_img, agriculture1, agriculture2, school1, school2, school3, community1, community2, community3, NEXA_LOGO,
}

export const categories = [
    "FASHION",
    "HOME_AND_LIVING",
    "ART_AND_DESIGN",
    "DRAMA_AND_THEATER",
    "MUSIC",
    "DANCE",
    "FILM_AND_MEDIA",
    "LIVE_ENTERTAINMENT",
    "COACHING_AND_MASTERCLASSES",
    "KENYAN_RENTAL_HOUSES",  // ← add this line
];

export const dummyRatingsData = [
    { id: "rat_1", rating: 4.8, review: "The choreography team delivered an exceptional modern dance routine for our national festival project. Very professional and creative handling of staging and expressions.", user: { name: 'Kristin Watson', image: service_img1 }, productId: "prod_1", createdAt: 'Sat Jul 19 2025 14:51:25 GMT', updatedAt: 'Sat Jul 19 2025 14:51:25 GMT', product: { name: 'Full-Crew Dance Choreography', category:'Modern dance', id:'prod_1'} },
    { id: "rat_2", rating: 5.0, review: "Stunning performance execution! The script adaptation for the solo verse was highly engaging and kept the festival crowd locked in.", user: { name: 'Jenny Wilson', image: service_img2 }, productId: "prod_2", createdAt: 'Sat Jul 19 2025 14:51:25 GMT', updatedAt: 'Sat Jul 19 2025 14:51:25 GMT', product: { name: 'National Festival Solo Verse Presentation', category:'Solo verse', id:'prod_3'} },
    { id: "rat_3", rating: 4.5, review: "The scriptwriting for our cultural theater display was sharp, timely, and balanced perfectly within the strict competitive running limits.", user: { name: 'Bessie Cooper', image: service_img3 }, productId: "prod_3", createdAt: 'Sat Jul 19 2025 14:51:25 GMT', updatedAt: 'Sat Jul 19 2025 14:51:25 GMT', product: { name: 'Custom Competitive Scriptwriting', category:'Theatre play', id:'prod_1'} },
    { id: "rat_4", rating: 5.0, review: "Excellent live musical performance tracking! High-quality stage coordination and beautiful arrangements.", user: { name: 'Kristin Watson', image: service_img4 }, productId: "prod_4", createdAt: 'Sat Jul 19 2025 14:51:25 GMT', updatedAt: 'Sat Jul 19 2025 14:51:25 GMT', product: { name: 'Live Vocalist & Afro-Pop Performance', category:'Singing', id:'prod_1'} },
    { id: "rat_5", rating: 4.7, review: "The modern dance arrangement captured our theme perfectly. Delivery of routine scripts and synopses was clear and well paced.", user: { name: 'Jenny Wilson', image: service_img5 }, productId: "prod_5", createdAt: 'Sat Jul 19 2025 14:51:25 GMT', updatedAt: 'Sat Jul 19 2025 14:51:25 GMT', product: { name: 'Contemporary Dance Showcase Package', category:'Contemporary dance', id:'prod_1'} },
    { id: "rat_6", rating: 5.0, review: "Incredible artistic energy. This crew redefined our cultural theater play project. Highly recommended service providers!", user: { name: 'Bessie Cooper', image: service_img6 }, productId: "prod_6", createdAt: 'Sat Jul 19 2025 14:51:25 GMT', updatedAt: 'Sat Jul 19 2025 14:51:25 GMT', product: { name: 'Stage Play Cast & Directing Set', category:'Stage play', id:'prod_1'} },
]

export const dummyStoreData = {
    id: "store_1",
    userId: "user_1",
    name: "Nexa Marketplace Entertainment Services",
    description: "Welcome to Nexa Marketplace Entertainment Services — your premium digital creative hub for sourcing expert choreographers, vocalists, scriptwriters, directors, and multimedia producers for national festivals, corporate events, and live staging.",
    username: "nexamarketplace",
    address: "Nexa Hub, 2nd Floor, Creative Arts Block, Eldoret, Kenya",
    status: "approved",
    isActive: true,
    logo: "/happy_store.webp",
    email: "entertainment@nexa.co.ke",
    contact: "+254 712 345 678",
    createdAt: "2025-09-04T09:04:16.189Z",
    updatedAt: "2026-05-29T15:00:00.000Z",
    user: {
        id: "user_31dOriXqC4TATvc0brIhlYbwwc5",
        name: "NexaAdmin",
        email: "admin@nexa.co.ke",
        image: gs_logo,
    }
}

export const productDummyData = [
    {
        id: "prod_1",
        name: "Full-Crew Modern Dance Choreography",
        description: "Professional high-energy choreography tailored for competitive arts festivals, national celebrations, and group musical stages. This premium package offers up to 10 minutes of fully synchronized routines with complete stage positioning charts, performance notes, and specialized music-track edits.",
        mrp: 20000,
        price: 16000,
        images: [ dance_img1, dance_img2, dance_img3],
        category: "DANCE",
        genre: "Modern Dance",
        storeId: "seller_1",
        inStock: true,
        store: dummyStoreData,
        rating: dummyRatingsData,
        createdAt: 'Sat Jul 29 2025 14:51:25 GMT',
        updatedAt: 'Sat Jul 29 2025 14:51:25 GMT',
    },
    {
        id: "prod_2",
        name: "Afro-Pop Vocalist Live Performance",
        description: "Captivating live music performances and vocal sets suitable for festivals and concerts. Includes granular arrangements and multi-lingual options.",
        mrp: 30000,
        price: 25000,
        images: [vocal_img1, vocal_img2, vocal_img3],
        storeId: "seller_1",
        inStock: true,
        store: dummyStoreData,
        category: "MUSIC",
        genre: "Afro-Pop / Live Vocal",
        rating: dummyRatingsData,
        createdAt: 'Sat Jul 28 2025 14:51:25 GMT',
        updatedAt: 'Sat Jul 28 2025 14:51:25 GMT',
    },
    {
        id: "prod_3",
        name: "National Festival Solo Verse Scripting",
        description: "Custom creative scripts and dramatic elocution layouts matching regulatory themes. Engineered carefully for powerful delivery in individual voice categories.",
        mrp: 8000,
        price: 6000,
        images: [Document_folder],
        storeId: "seller_1",
        inStock: true,
        store: dummyStoreData,
        category: "DRAMA_AND_THEATER",
        genre: "Solo Verse",
        rating: dummyRatingsData,
        createdAt: 'Sat Jul 27 2025 14:51:25 GMT',
        updatedAt: 'Sat Jul 27 2025 14:51:25 GMT',
    },
    {
        id: "prod_4",
        name: "Theatrical Production Script & Synopsis",
        description: "A comprehensive, multi-act script package for competitive drama categories. Delivers original, engaging narratives alongside deep-dive structural synopses.",
        mrp: 18000,
        price: 12000,
        images: [stage_play_img],
        storeId: "seller_1",
        inStock: true,
        store: dummyStoreData,
        category: "DRAMA_AND_THEATER",
        genre: "Theatre Play",
        rating: dummyRatingsData,
        createdAt: 'Sat Jul 26 2025 14:51:25 GMT',
        updatedAt: 'Sat Jul 26 2025 14:51:25 GMT',
    },
    {
        id: "prod_5",
        name: "Contemporary Fusion Staging Design",
        description: "Bespoke contemporary dance routine blueprint incorporating structural themes, unique tracking patterns, and high emotional resonance setups.",
        mrp: 22000,
        price: 18000,
        images: [contemporary_img],
        storeId: "seller_1",
        inStock: true,
        store: dummyStoreData,
        category: "DANCE",
        genre: "Contemporary Dance",
        rating: [...dummyRatingsData, ...dummyRatingsData],
        createdAt: 'Sat Jul 25 2025 14:51:25 GMT',
        updatedAt: 'Sat Jul 25 2025 14:51:25 GMT',
    },
    {
        id: "prod_6",
        name: "Full-Length Stage Play Casting & Directing Package",
        description: "Complete professional casting alignment, script breakdown direction guidelines, and direct talent onboarding options for massive public exhibitions.",
        mrp: 45000,
        price: 35000,
        images: [play_img],
        storeId: "seller_1",
        inStock: true,
        store: dummyStoreData,
        category: "DRAMA_AND_THEATER",
        genre: "Stage Play",
        rating: [...dummyRatingsData, ...dummyRatingsData],
        createdAt: 'Sat Jul 25 2025 14:51:25 GMT',
        updatedAt: 'Sat Jul 25 2025 14:51:25 GMT',
    },
    {
        id: "prod_7",
        name: "Cultural Creative Cross-Dance Guide",
        description: "Specialized cultural movement training logs, style-merging choreography breakdowns, and dynamic live review consultations.",
        mrp: 15000,
        price: 12500,
        images: [cultural_creative_img],
        storeId: "seller_1",
        inStock: true,
        store: dummyStoreData,
        category: "DANCE",
        genre: "Cultural Creative Dance",
        rating: [...dummyRatingsData, ...dummyRatingsData],
        createdAt: 'Sat Jul 24 2025 14:51:25 GMT',
        updatedAt: 'Sat Jul 24 2025 14:51:25 GMT',
    },
    {
        id: "prod_8",
        name: "Epic Choral Staging Coordination",
        description: "Technical audio balance instructions, positioning structures, and complete presentation design for complex grand vocal ensembles.",
        mrp: 25000,
        price: 20000,
        images: [choral_verse_img],
        storeId: "seller_1",
        inStock: true,
        store: dummyStoreData,
        category: "MUSIC",
        genre: "Choral Singing / Ensemble",
        rating: [...dummyRatingsData, ...dummyRatingsData],
        createdAt: 'Sat Jul 23 2025 14:51:25 GMT',
        updatedAt: 'Sat Jul 23 2025 14:51:25 GMT',
    },
    {
        id: "prod_9",
        name: "Monologue Performance Directing Script",
        description: "Intense individual dramatic scripts fine-tuned for high-impact pacing, emotional projection boundaries, and national talent auditions.",
        mrp: 6000,
        price: 4500,
        images: [monologue_img],
        storeId: "seller_1",
        inStock: true,
        store: dummyStoreData,
        category: "DRAMA_AND_THEATER",
        genre: "Solo Verse / Monologue",
        rating: [...dummyRatingsData, ...dummyRatingsData],
        createdAt: 'Sat Jul 22 2025 14:51:25 GMT',
        updatedAt: 'Sat Jul 22 2025 14:51:25 GMT',
    },
    {
        id: "prod_10",
        name: "Comedy Stage Script Treatment",
        description: "Engaging script production balancing witty local humor, structured transitions, and customized integration pathways for rhythmic musical interludes.",
        mrp: 20000,
        price: 16000,
        images: [comedy_img],
        storeId: "seller_1",
        inStock: true,
        store: dummyStoreData,
        category: "DRAMA_AND_THEATER",
        genre: "Theatre Play / Comedy",
        rating: [...dummyRatingsData, ...dummyRatingsData],
        createdAt: 'Sat Jul 21 2025 14:51:25 GMT',
        updatedAt: 'Sat Jul 21 2025 14:51:25 GMT',
    },
    {
        id: "prod_11",
        name: "Acoustic Stage Set & Instrumental Coordination",
        description: "Clean track arrangements and audio positioning layouts designed specifically for premium small-scale coffeehouse or private gallery exhibitions.",
        mrp: 14000,
        price: 11000,
        images: [contemporary_img],
        storeId: "seller_1",
        inStock: true,
        store: dummyStoreData,
        category: "MUSIC",
        genre: "Acoustic Singing / Live Session",
        rating: [...dummyRatingsData, ...dummyRatingsData],
        createdAt: 'Sat Jul 20 2025 14:51:25 GMT',
        updatedAt: 'Sat Jul 20 2025 14:51:25 GMT',
    },
    {
        id: "prod_12",
        name: "Musical Live Scoring Playbook",
        description: "Full stage play audio track matching cue books, emotional underscoring beats, and transition pacing notes for live production crews.",
        mrp: 30000,
        price: 24000,
        images: [vocal_img2],
        storeId: "seller_1",
        inStock: true,
        store: dummyStoreData,
        category: "FILM_AND_MEDIA",
        genre: "Sound Scoring / Stage Play Audio",
        rating: [...dummyRatingsData, ...dummyRatingsData],
        createdAt: 'Sat Jul 19 2025 14:51:25 GMT',
        updatedAt: 'Sat Jul 19 2025 14:51:25 GMT',
    },
    {
        id: "prod_13",
        name: "Advanced Choreography Workshop Guide",
        description: "Comprehensive blueprint including sync guidelines, modern formation changes, and specific execution notes for large team performances.",
        mrp: 12000,
        price: 9500,
        images: [service_img9],
        storeId: "seller_1",
        inStock: true,
        store: dummyStoreData,
        category: "COACHING_AND_MASTERCLASSES",
        genre: "Modern Dance Education",
        rating: dummyRatingsData,
        createdAt: 'Sat Jul 18 2025 12:00:00 GMT',
        updatedAt: 'Sat Jul 18 2025 12:00:00 GMT',
    },
    {
        id: "prod_14",
        name: "Solo Verse Pitch & Diction Training Log",
        description: "Detailed voice analysis workbook covering projection milestones, rhythmic breathing intervals, and premium cadence blueprints.",
        mrp: 5000,
        price: 4000,
        images: [solo_verse_img],
        storeId: "seller_1",
        inStock: true,
        store: dummyStoreData,
        category: "COACHING_AND_MASTERCLASSES",
        genre: "Solo Verse Coaching",
        rating: dummyRatingsData,
        createdAt: 'Sat Jul 17 2025 11:30:00 GMT',
        updatedAt: 'Sat Jul 17 2025 11:30:00 GMT',
    },
    {
        id: "prod_15",
        name: "Theatrical Production Script Review & Audit",
        description: "Expert editorial analysis of stage scripts, ensuring compliance with festival timeframes, narrative flow metrics, and theme alignment.",
        mrp: 15000,
        price: 11500,
        images: [service_img11],
        storeId: "seller_1",
        inStock: true,
        store: dummyStoreData,
        category: "FILM_AND_MEDIA",
        genre: "Script Editing / Theatre Play",
        rating: dummyRatingsData,
        createdAt: 'Sat Jul 16 2025 10:15:00 GMT',
        updatedAt: 'Sat Jul 16 2025 10:15:00 GMT',
    },
    {
        id: "prod_16",
        name: "Vocal Ensemble Stage Arrangement Logistics",
        description: "Full mapping configurations for mic setups, choral layouts, and echo suppression tactics designed for acoustic festival arenas.",
        mrp: 21000,
        price: 17500,
        images: [service_img12],
        storeId: "seller_1",
        inStock: true,
        store: dummyStoreData,
        category: "LIVE_ENTERTAINMENT",
        genre: "Live Stage Production Coordination",
        rating: dummyRatingsData,
        createdAt: 'Sat Jul 15 2025 09:00:00 GMT',
        updatedAt: 'Sat Jul 15 2025 09:00:00 GMT',
    },
    {
        id: "prod_17",
        name: "Hamlet - Opening Night Performance",
        description: "Experience Shakespeare's timeless tragedy live on stage. This opening night performance features acclaimed actors in the lead roles, with stunning set design and costume work. Perfect for theatre enthusiasts and first-time attendees alike.",
        mrp: 2500,
        price: 2000,
        images: [theatre_img],
        category: "DRAMA_AND_THEATER",
        genre: "Theatre Performance",
        type: "IN_PERSON_SESSION",
        eventDate: "2026-06-15T19:30:00.000Z",
        maxCapacity: 150,
        ticketsSold: 23,
        downloadUrl: null,
        isAvailable: true,
        storeId: "seller_1",
        inStock: true,
        store: dummyStoreData,
        rating: dummyRatingsData,
        createdAt: 'Sat Jul 14 2025 14:51:25 GMT',
        updatedAt: 'Sat Jul 14 2025 14:51:25 GMT',
    }
];

export const ourSpecsData = [
  { 
    title: "Instant Script & Asset Delivery", 
    description: "Get direct access to purchase text synopses, audio stems, and structural blueprints securely within moments of checkout.", 
    icon: ZapIcon, 
    accent: '#FFAD51'
  },
  { 
    title: "Secure Artist Escrow Contracts", 
    description: "Your financial investment is safe. Booking fees are verified and held in escrow, releasing only when performance milestones are achieved.", 
    icon: ShieldCheckIcon, 
    accent: '#78B2FF'
  },
  { 
    title: "24/7 Production Logistics", 
    description: "Our dedicated management support help Desk helps resolve scheduling, script adjustments, or talent changes smoothly anytime.", 
    icon: HeadphonesIcon, 
    accent: '#A15EFF'
  }
];

export const addressDummyData = {
    id: "addr_1",
    userId: "user_1",
    name: "Issah Chagali",
    email: "issah@example.com",
    street: "Digital Access Only",
    city: "Eldoret",
    state: "Uasin Gishu",
    zip: "30100",
    country: "Kenya",
    phone: "+254 712 345 678",
    createdAt: '2026-05-15T14:51:25.000Z',
};

export const couponDummyData = [
    { code: "NEXA20", description: "20% Off for New Producers", discount: 20, forNewUser: true, forMember: false, isPublic: false, expiresAt: "2026-12-31T00:00:00.000Z", createdAt: "2025-08-22T08:35:31.183Z" },
    { code: "FESTIVAL10", description: "10% Off Strategy Audits", discount: 10, forNewUser: true, forMember: false, isPublic: false, expiresAt: "2026-12-31T00:00:00.000Z", createdAt: "2025-08-22T08:35:50.653Z" },
    { code: "CREATIVE20", description: "20% Off Script Writing", discount: 20, forNewUser: false, forMember: false, isPublic: false, expiresAt: "2026-12-31T00:00:00.000Z", createdAt: "2025-08-22T08:42:00.811Z" },
    { code: "TALENT10", description: "10% Off All Booking Packs", discount: 10, forNewUser: false, forMember: false, isPublic: false, expiresAt: "2026-12-31T00:00:00.000Z", createdAt: "2025-08-22T08:42:21.279Z" }
]

export const dummyUserData = {
    id: "user_31dQbH27HVtovbs13X2cmqefddM",
    name: "Nexa User",
    email: "user@nexa.co.ke",
    image: gs_logo,
    cart: {}
}

export const orderDummyData = [
    {
        id: "cmemm75h5001jtat89016h1p3",
        total: 55000,
        status: "CONFIRMED",
        userId: "user_31dQbH27HVtovbs13X2cmqefddM",
        storeId: "cmemkqnzm000htat8u7n8cpte",
        isPaid: true,
        paymentMethod: "STRIPE",
        createdAt: "2026-05-15T09:15:03.929Z",
        updatedAt: "2026-05-15T09:15:50.723Z",
        isCouponUsed: true,
        coupon: { 
            code: "NEXA20", 
            discount: 20 
        },
        user: {
            id: "user_31dQbH27HVtovbs13X2cmqefddM",
            name: "Nexa User",
            email: "user@nexa.co.ke"
        },
        orderItems: [
            { 
                orderId: "cmemm75h5001jtat89016h1p3", 
                productId: "prod_1", 
                quantity: 1, 
                price: 30000, 
                accessKey: "NEXA-DANCE-STAGE-99A",
                product: {
                    id: "prod_1",
                    name: "Full-Crew Modern Dance Choreography",
                    category: "DANCE",
                    type: "LIVE_STREAM_EVENT",
                    images: []
                }
            },
            { 
                orderId: "cmemm75h5001jtat89016h1p3", 
                productId: "prod_2", 
                quantity: 1, 
                price: 25000, 
                accessKey: "NEXA-VOCAL-AUDIO-77B",
                product: {
                    id: "prod_2",
                    name: "Afro-Pop Vocalist Live Performance",
                    category: "MUSIC",
                    type: "DIGITAL_DOWNLOAD",
                    images: []
                }
            }
        ]
    }
]

export const storesDummyData = [
    {
        id: "cmemkb98v0001tat8r1hiyxhn",
        userId: "user_31dOriXqC4TATvc0brIhlYbwwc5",
        name: "Eldoret Dance Syndicate",
        description: "A premier creative hub aggregating professional choreographers and instructors focused on regional and national stage festivals.",
        username: "eldodance",
        address: "Kenyatta Street, Eldoret, Kenya",
        status: "approved",
        isActive: true,
        logo: gs_logo,
        email: "syndicate@nexa.co.ke",
        contact: "+254 700 111 222",
        createdAt: "2025-08-22T08:22:16.189Z",
        updatedAt: "2025-08-22T08:22:44.273Z",
        user: dummyUserData,
    },
    {
        id: "cmemkqnzm000htat8u7n8cpte",
        userId: "user_31dQbH27HVtovbs13X2cmqefddM",
        name: "Nexa Marketplace Entertainment Services",
        description: "Your complete workspace source for verified performance talent and structured theatrical arrangements.",
        username: "nexamarketplace",
        address: "Creative Arts Block, Eldoret, Kenya",
        status: "approved",
        isActive: true,
        logo: "/happy_store.webp",
        email: "entertainment@nexa.co.ke",
        contact: "+254 712 345 678",
        createdAt: "2025-08-22T08:34:15.155Z",
        updatedAt: "2026-05-29T15:00:00.000Z",
        user: dummyUserData,
    }
]

export const dummyAdminDashboardData = {
    "orders": 14,
    "stores": 2,
    "products": 17,
    "revenue": "246000",
    "allOrders": [
        { "createdAt": "2025-08-20T08:46:58.239Z", "total": 15000 },
        { "createdAt": "2025-08-22T08:46:21.818Z", "total": 25000 },
        { "createdAt": "2025-08-25T09:14:35.923Z", "total": 35000 }
    ]
}

export const dummyStoreDashboardData = {
    "ratings": dummyRatingsData,
    "totalOrders": 1,
    "totalEarnings": 40000,
    "totalProducts": 16
};
