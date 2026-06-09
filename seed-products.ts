import "dotenv/config";
import prisma from "./lib/prisma";



const imageMap: Record<string, string[]> = {
  prod_1: ["/images/dance_img1.jpeg", "/images/dance_img2.jpeg", "/images/dance_img3.jpeg"],
  prod_2: ["/images/vocal_img1.jpeg", "/images/vocal_img2.jpeg", "/images/vocal_img3.jpeg"],
  prod_3: ["/images/Document_folder.jpg"],
  prod_4: ["/images/stage_play_img.jpeg"],
  prod_5: ["/images/contemporary_img.jpeg"],
  prod_6: ["/images/play_img.jpeg"],
  prod_7: ["/images/cultural_creative_img.jpeg"],
  prod_8: ["/images/choral_verse_img.jpeg"],
  prod_9: ["/images/monologue_img.jpeg"],
  prod_10: ["/images/comedy_img.jpeg"],
  prod_11: ["/images/contemporary_img.jpeg"],
  prod_12: ["/images/vocal_img2.jpeg"],
  prod_13: ["/images/service_img9.jpeg"],
  prod_14: ["/images/solo_verse_img.jpeg"],
  prod_15: ["/images/service_img11.jpeg"],
  prod_16: ["/images/service_img12.jpeg"],
  prod_17: ["/images/theatre_img.jpeg"],
};

async function main() {
  console.log("Clearing existing products...");
  await prisma.product.deleteMany({});

  const products = [
    { id: "prod_1", name: "Full-Crew Modern Dance Choreography", description: "Professional high-energy choreography tailored for competitive arts festivals, national celebrations, and group musical stages. This premium package offers up to 10 minutes of fully synchronized routines with complete stage positioning charts, performance notes, and specialized music-track edits.", mrp: 20000, price: 16000, category: "DANCE", subCategory: "Modern Dance", type: "LIVE_STREAM_EVENT", storeId: null, isAvailable: true, ticketsSold: 0 },
    { id: "prod_2", name: "Afro-Pop Vocalist Live Performance", description: "Captivating live music performances and vocal sets suitable for festivals and concerts. Includes granular arrangements and multi-lingual options.", mrp: 30000, price: 25000, category: "MUSIC", subCategory: "Afro-Pop / Live Vocal", type: "LIVE_STREAM_EVENT", storeId: null, isAvailable: true, ticketsSold: 0 },
    { id: "prod_3", name: "National Festival Solo Verse Scripting", description: "Custom creative scripts and dramatic elocution layouts matching regulatory themes. Engineered carefully for powerful delivery in individual voice categories.", mrp: 8000, price: 6000, category: "DRAMA_AND_THEATER", subCategory: "Solo Verse", type: "DIGITAL_DOWNLOAD", storeId: null, isAvailable: true, ticketsSold: 0 },
    { id: "prod_4", name: "Theatrical Production Script & Synopsis", description: "A comprehensive, multi-act script package for competitive drama categories. Delivers original, engaging narratives alongside deep-dive structural synopses.", mrp: 18000, price: 12000, category: "DRAMA_AND_THEATER", subCategory: "Theatre Play", type: "DIGITAL_DOWNLOAD", storeId: null, isAvailable: true, ticketsSold: 0 },
    { id: "prod_5", name: "Contemporary Fusion Staging Design", description: "Bespoke contemporary dance routine blueprint incorporating structural themes, unique tracking patterns, and high emotional resonance setups.", mrp: 22000, price: 18000, category: "DANCE", subCategory: "Contemporary Dance", type: "LIVE_STREAM_EVENT", storeId: null, isAvailable: true, ticketsSold: 0 },
    { id: "prod_6", name: "Full-Length Stage Play Casting & Directing Package", description: "Complete professional casting alignment, script breakdown direction guidelines, and direct talent onboarding options for massive public exhibitions.", mrp: 45000, price: 35000, category: "DRAMA_AND_THEATER", subCategory: "Stage Play", type: "LIVE_STREAM_EVENT", storeId: null, isAvailable: true, ticketsSold: 0 },
    { id: "prod_7", name: "Cultural Creative Cross-Dance Guide", description: "Specialized cultural movement training logs, style-merging choreography breakdowns, and dynamic live review consultations.", mrp: 15000, price: 12500, category: "DANCE", subCategory: "Cultural Creative Dance", type: "LIVE_STREAM_EVENT", storeId: null, isAvailable: true, ticketsSold: 0 },
    { id: "prod_8", name: "Epic Choral Staging Coordination", description: "Technical audio balance instructions, positioning structures, and complete presentation design for complex grand vocal ensembles.", mrp: 25000, price: 20000, category: "MUSIC", subCategory: "Choral Singing / Ensemble", type: "LIVE_STREAM_EVENT", storeId: null, isAvailable: true, ticketsSold: 0 },
    { id: "prod_9", name: "Monologue Performance Directing Script", description: "Intense individual dramatic scripts fine-tuned for high-impact pacing, emotional projection boundaries, and national talent auditions.", mrp: 6000, price: 4500, category: "DRAMA_AND_THEATER", subCategory: "Solo Verse / Monologue", type: "DIGITAL_DOWNLOAD", storeId: null, isAvailable: true, ticketsSold: 0 },
    { id: "prod_10", name: "Comedy Stage Script Treatment", description: "Engaging script production balancing witty local humor, structured transitions, and customized integration pathways for rhythmic musical interludes.", mrp: 20000, price: 16000, category: "DRAMA_AND_THEATER", subCategory: "Theatre Play / Comedy", type: "DIGITAL_DOWNLOAD", storeId: null, isAvailable: true, ticketsSold: 0 },
    { id: "prod_11", name: "Acoustic Stage Set & Instrumental Coordination", description: "Clean track arrangements and audio positioning layouts designed specifically for premium small-scale coffeehouse or private gallery exhibitions.", mrp: 14000, price: 11000, category: "MUSIC", subCategory: "Acoustic Singing / Live Session", type: "LIVE_STREAM_EVENT", storeId: null, isAvailable: true, ticketsSold: 0 },
    { id: "prod_12", name: "Musical Live Scoring Playbook", description: "Full stage play audio track matching cue books, emotional underscoring beats, and transition pacing notes for live production crews.", mrp: 30000, price: 24000, category: "FILM_AND_MEDIA", subCategory: "Sound Scoring / Stage Play Audio", type: "SUBSCRIPTION", storeId: null, isAvailable: true, ticketsSold: 0 },
    { id: "prod_13", name: "Advanced Choreography Workshop Guide", description: "Comprehensive blueprint including sync guidelines, modern formation changes, and specific execution notes for large team performances.", mrp: 12000, price: 9500, category: "COACHING_AND_MASTERCLASSES", subCategory: "Modern Dance Education", type: "DIGITAL_DOWNLOAD", storeId: null, isAvailable: true, ticketsSold: 0 },
    { id: "prod_14", name: "Solo Verse Pitch & Diction Training Log", description: "Detailed voice analysis workbook covering projection milestones, rhythmic breathing intervals, and premium cadence blueprints.", mrp: 5000, price: 4000, category: "COACHING_AND_MASTERCLASSES", subCategory: "Solo Verse Coaching", type: "DIGITAL_DOWNLOAD", storeId: null, isAvailable: true, ticketsSold: 0 },
    { id: "prod_15", name: "Theatrical Production Script Review & Audit", description: "Expert editorial analysis of stage scripts, ensuring compliance with festival timeframes, narrative flow metrics, and theme alignment.", mrp: 15000, price: 11500, category: "FILM_AND_MEDIA", subCategory: "Script Editing / Theatre Play", type: "DIGITAL_DOWNLOAD", storeId: null, isAvailable: true, ticketsSold: 0 },
    { id: "prod_16", name: "Vocal Ensemble Stage Arrangement Logistics", description: "Full mapping configurations for mic setups, choral layouts, and echo suppression tactics designed for acoustic festival arenas.", mrp: 21000, price: 17500, category: "LIVE_ENTERTAINMENT", subCategory: "Live Stage Production Coordination", type: "IN_PERSON_SESSION", storeId: null, isAvailable: true, ticketsSold: 0 },
    { id: "prod_17", name: "Hamlet - Opening Night Performance", description: "Experience Shakespeare's timeless tragedy live on stage. This opening night performance features acclaimed actors in the lead roles, with stunning set design and costume work. Perfect for theatre enthusiasts and first-time attendees alike.", mrp: 2500, price: 2000, category: "DRAMA_AND_THEATER", subCategory: "Theatre Performance", type: "IN_PERSON_SESSION", storeId: null, isAvailable: true, eventDate: new Date("2026-06-15T19:30:00.000Z"), maxCapacity: 150, ticketsSold: 23 },
  ];

  for (const p of products) {
    const created = await prisma.product.create({
      data: {
        ...p,
        images: imageMap[p.id] || [],
        videoPreviewUrl: null,
        videoPreviews: [],
        audioPreviews: [],
        pdfPreviews: [],
        eventDate: p.eventDate ? new Date(p.eventDate) : undefined,
        createdAt: new Date(),
        updatedAt: new Date(),
      }
    });
    console.log(`Created product: ${created.id} (${created.name})`);
  }

  console.log("All products seeded!");
}

main()
  .catch((e) => console.error("Seed error:", e))
  .finally(async () => await prisma.$disconnect());