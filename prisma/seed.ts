import prisma from "../lib/prisma.js";

const VOTE_OPTIONS = [
  { name: "Afrobeats", category: "MUSIC_GENRE" },
  { name: "Gospel", category: "MUSIC_GENRE" },
  { name: "RnB", category: "MUSIC_GENRE" },
  { name: "Hip Hop", category: "MUSIC_GENRE" },
  { name: "Reggae & Dancehall", category: "MUSIC_GENRE" },
  { name: "Gengetone", category: "MUSIC_GENRE" },
  { name: "Action", category: "MOVIE_GENRE" },
  { name: "Romance", category: "MOVIE_GENRE" },
  { name: "Thriller", category: "MOVIE_GENRE" },
  { name: "Horror", category: "MOVIE_GENRE" },
  { name: "Kenyan Cinema", category: "MOVIE_GENRE" },
  { name: "Stand-up", category: "COMEDY_GENRE" },
  { name: "Skits", category: "COMEDY_GENRE" },
  { name: "Satire", category: "COMEDY_GENRE" },
  { name: "Fashion", category: "MODELING_CATEGORY" },
  { name: "Runway", category: "MODELING_CATEGORY" },
  { name: "Commercial", category: "MODELING_CATEGORY" },
  { name: "Plus Size", category: "MODELING_CATEGORY" },
  { name: "Editorial", category: "MODELING_CATEGORY" },
  { name: "Afrobeat Dance", category: "DANCE_GENRE" },
  { name: "Hip Hop Dance", category: "DANCE_GENRE" },
  { name: "Contemporary", category: "DANCE_GENRE" },
  { name: "True Crime", category: "PODCAST_CATEGORY" },
  { name: "Business & Finance", category: "PODCAST_CATEGORY" },
  { name: "Lifestyle & Wellness", category: "PODCAST_CATEGORY" },
  { name: "Reality TV", category: "TV_SHOW_GENRE" },
  { name: "Drama Series", category: "TV_SHOW_GENRE" },
];

async function main() {
  const adminEmail = process.env.ADMIN_EMAIL || "chagaliissah311@gmail.com";
  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: { name: "Admin", email: adminEmail, role: "ADMIN" },
  });
  console.log("Admin user seeded");

  for (const opt of VOTE_OPTIONS) {
    await prisma.voteOption.upsert({
      where: { id: opt.name.toLowerCase().replace(/[^a-z0-9]/g, "-").slice(0, 60) },
      update: {},
      create: { id: opt.name.toLowerCase().replace(/[^a-z0-9]/g, "-").slice(0, 60), name: opt.name, category: opt.category as any },
    });
  }
  console.log(`${VOTE_OPTIONS.length} vote options seeded`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });

