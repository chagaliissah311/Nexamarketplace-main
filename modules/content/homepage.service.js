// Homepage content service. Consumers import through modules/content/index.js.
import prisma from "@/lib/prisma";

const PROFILE_ID = "default";

export async function getPublicProfile() {
  try {
    const profile = await prisma.publicProfile.findUnique({
      where: { id: PROFILE_ID },
      include: { people: { orderBy: [{ group: "asc" }, { sortOrder: "asc" }] } },
    });
    if (!profile) return null;
    return {
      published: profile.published,
      eyebrow: profile.eyebrow,
      title: profile.title,
      intro: profile.intro,
      vision: profile.vision,
      mission: profile.mission,
      contactEmail: profile.contactEmail || "",
      leadership: profile.people.filter((person) => person.group === "leadership").map(toPublicPerson),
      contributors: profile.people.filter((person) => person.group === "contributors").map(toPublicPerson),
      sponsors: profile.people.filter((person) => person.group === "sponsors").map(toPublicPerson),
      ambassadors: profile.people.filter((person) => person.group === "ambassadors").map(toPublicPerson),
    };
  } catch {
    return null;
  }
}

function toPublicPerson(person) {
  return {
    id: person.id,
    name: person.name,
    role: person.role,
    bio: person.bio || "",
    image: person.imageUrl || "",
    imageAlt: person.imageAlt || person.name,
    profileUrl: person.profileUrl || "",
    socialLinks: Array.isArray(person.socialLinks) ? person.socialLinks : [],
  };
}

export async function syncPublicProfile(aboutPage) {
  const groups = ["leadership", "contributors", "sponsors", "ambassadors"];
  const people = groups.flatMap((group) => (Array.isArray(aboutPage?.[group]) ? aboutPage[group] : []).map((person, sortOrder) => ({
    id: typeof person.id === "string" && person.id.length > 20 ? person.id : undefined,
    group,
    sortOrder,
    name: String(person.name || "Untitled").trim(),
    role: String(person.role || "").trim(),
    bio: String(person.bio || "").trim() || null,
    imageUrl: typeof person.image === "string" && !person.image.startsWith("data:") ? person.image : null,
    imageFileId: person.imageFileId || null,
    imageAlt: String(person.imageAlt || person.name || "").trim() || null,
    profileUrl: String(person.profileUrl || "").trim() || null,
    socialLinks: Array.isArray(person.socialLinks)
      ? person.socialLinks.filter((link) => link && typeof link === "object" && ["linkedin", "instagram", "facebook", "x", "youtube", "website"].includes(link.platform) && /^https:\/\//i.test(String(link.url || ""))).map((link) => ({ platform: link.platform, url: String(link.url).trim() }))
      : [],
  })));

  await prisma.$transaction(async (tx) => {
    await tx.publicProfile.upsert({
      where: { id: PROFILE_ID },
      update: {
        published: aboutPage?.published !== false,
        eyebrow: String(aboutPage?.eyebrow || ""),
        title: String(aboutPage?.title || ""),
        intro: String(aboutPage?.intro || ""),
        vision: String(aboutPage?.vision || ""),
        mission: String(aboutPage?.mission || ""),
        contactEmail: String(aboutPage?.contactEmail || "") || null,
      },
      create: {
        id: PROFILE_ID,
        published: aboutPage?.published !== false,
        eyebrow: String(aboutPage?.eyebrow || ""),
        title: String(aboutPage?.title || ""),
        intro: String(aboutPage?.intro || ""),
        vision: String(aboutPage?.vision || ""),
        mission: String(aboutPage?.mission || ""),
        contactEmail: String(aboutPage?.contactEmail || "") || null,
      },
    });
    await tx.publicProfilePerson.deleteMany({ where: { profileId: PROFILE_ID } });
    if (people.length) await tx.publicProfilePerson.createMany({ data: people.map(({ id, ...person }) => ({ ...person, profileId: PROFILE_ID })) });
  });
}

export async function findUserStore(userId) {
  return prisma.store.findUnique({
    where: { userId },
    select: { id: true },
  }).catch(() => null);
}

export async function upsertFeaturedProducts(featuredProductsList, fallbackStoreId) {
  const results = [];
  for (const prod of featuredProductsList) {
    const productIdStr = String(prod.id || "");
    if (!productIdStr.startsWith("prod_")) continue;

    const assignedStoreId = prod.storeId || fallbackStoreId;
    if (!assignedStoreId) continue;

    try {
      const product = await prisma.product.upsert({
        where: { id: productIdStr },
        update: {
          name: prod.name || "Untitled Auto-Created Product",
          description: prod.description || "No description provided.",
          price: parseFloat(prod.price || "0"),
          mrp: parseFloat(prod.mrp || prod.price || "0"),
          images: Array.isArray(prod.images) ? prod.images : prod.image ? [prod.image] : [],
          category: prod.category || "MUSIC",
          isAvailable: prod.isAvailable !== false,
          storeId: String(assignedStoreId),
        },
        create: {
          id: productIdStr,
          name: prod.name || "Untitled Auto-Created Product",
          description: prod.description || "No description provided.",
          price: parseFloat(prod.price || "0"),
          mrp: parseFloat(prod.mrp || prod.price || "0"),
          images: Array.isArray(prod.images) ? prod.images : prod.image ? [prod.image] : [],
          category: prod.category || "MUSIC",
          subCategory: prod.subCategory || "Featured Listings",
          type: "DIGITAL_DOWNLOAD",
          isAvailable: prod.isAvailable !== false,
          storeId: String(assignedStoreId),
        },
      });
      results.push({ productId: productIdStr, storeId: assignedStoreId, success: true });
    } catch (dbSyncError) {
      results.push({ productId: productIdStr, storeId: assignedStoreId, success: false, error: dbSyncError.message });
    }
  }
  return results;
}

export async function deleteHomepageItem(type, targetId) {
  if (targetId.startsWith("prod_")) {
    const existingProduct = await prisma.product.findUnique({ where: { id: targetId } });
    if (existingProduct) {
      await prisma.product.delete({ where: { id: targetId } });
      try {
        const { invalidateCacheTag } = await import('@/lib/cache');
        await invalidateCacheTag('cache:products:keys');
        await invalidateCacheTag(`cache:store-products:${existingProduct.storeId}:keys`);
      } catch (e) {}
      return { deleted: true };
    }
  }
  return { deleted: false };
}
