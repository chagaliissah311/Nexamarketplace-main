import { NextResponse } from "next/server";
import { auth, currentUser } from "@clerk/nextjs/server";
import { findUser } from "@/modules/identity";
import fs from "fs/promises";
import path from "path";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { upsertFeaturedProducts, findUserStore, deleteHomepageItem, getPublicProfile, syncPublicProfile } from "@/modules/content/index.js";
import redis from "@/lib/redisClient";
import logger from "@/lib/logger";
import { clearHomepageConfigCache, getHomepageConfig } from "@/modules/content/index.js";
import { sanitizeHomepageConfig } from "@/lib/homepageConfig";

const log = logger.child({ route: "/api/homepage" });
const DATA_PATH = path.join(process.cwd(), "data", "homepage.json");

export const dynamic = "force-dynamic";

async function uploadBase64ToImageKit(base64, filename, folder = "homepage/hero-slides") {
  const { default: imagekit } = await import("@/configs/imageKit");
  const matches = base64.match(/^data:(.+);base64,(.+)$/);
  if (!matches) return base64;
  const mime = matches[1];
  const buffer = Buffer.from(matches[2], "base64");
  const ext = mime.split("/")[1]?.split("+")[0] || "bin";
  const response = await imagekit.upload({
    file: buffer,
    fileName: `${filename || "slide"}-${Date.now()}.${ext}`,
    folder,
  });
  return {
    url: imagekit.url({ path: response.filePath, transformation: [{ quality: "auto" }, { format: "webp" }, { width: "1200" }] }),
    fileId: response.fileId || null,
  };
}

function isBase64Image(value) {
  return typeof value === "string" && value.startsWith("data:image");
}

async function migrateHeroSlideImages(body) {
  if (!body?.heroSlides?.length) return body;
  const updated = [...body.heroSlides];
  for (let i = 0; i < updated.length; i++) {
    if (isBase64Image(updated[i]?.image)) {
      updated[i] = {
        ...updated[i],
        image: (await uploadBase64ToImageKit(updated[i].image, `slide-${i + 1}`)).url,
      };
    }
  }
  return { ...body, heroSlides: updated };
}

async function migrateAboutImages(body) {
  if (!body?.aboutPage || typeof body.aboutPage !== "object") return body;

  const aboutPage = { ...body.aboutPage };
  for (const group of ["leadership", "contributors", "sponsors", "ambassadors"]) {
    if (!Array.isArray(aboutPage[group])) continue;
    aboutPage[group] = [...aboutPage[group]];
    for (let i = 0; i < aboutPage[group].length; i++) {
      const entry = aboutPage[group][i];
      if (isBase64Image(entry?.image)) {
        const uploaded = await uploadBase64ToImageKit(entry.image, `about-${group}-${i + 1}`, "public-profile");
        aboutPage[group][i] = {
          ...entry,
          image: uploaded.url,
          imageFileId: uploaded.fileId,
        };
      }
    }
  }

  return { ...body, aboutPage };
}

export async function GET() {
  try {
    const cacheKey = "cache:homepage:config:v3";
    try {
      const cached = await redis.get(cacheKey);
      if (cached) {
        const safeCached = sanitizeHomepageConfig(JSON.parse(cached));
        log.debug({ event: "cache_hit" }, "Homepage config served from Redis");
        return NextResponse.json(safeCached, {
          headers: { "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=30" },
        });
      }
    } catch {}

    const parsed = sanitizeHomepageConfig(await getHomepageConfig());
    const publicProfile = await getPublicProfile();
    if (publicProfile) parsed.aboutPage = publicProfile;
    try {
      await redis.setex(cacheKey, 300, JSON.stringify(parsed));
    } catch {}
    return NextResponse.json(parsed, {
      headers: { "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=30" },
    });
  } catch (err) {
    log.error({ error: { message: err.message, stack: err.stack } }, "Failed to read homepage.json");
    return NextResponse.json({}, { status: 200, headers: { "Cache-Control": "no-store" } });
  }
}

export async function POST(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`homepage:${ip}`, 20, 60000);
    if (!limit.allowed) {
      const retryAfterSeconds = Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000));
      return NextResponse.json({ error: "Too many requests", retryAfter: limit.resetAt }, { status: 429, headers: { 'Retry-After': String(retryAfterSeconds) } });
    }

    const clerkUser = await currentUser();
    const clerkEmail = clerkUser?.emailAddresses?.[0]?.emailAddress?.toLowerCase() || "";

    const adminEmail = (process.env.ADMIN_EMAIL || "").toLowerCase();
    const isAdminByEmail = adminEmail !== "" && clerkEmail === adminEmail;

    const user = await findUser(userId, { select: { role: true } }).catch(() => null);

    const isAdminByDb = user?.role === "ADMIN";

    if (!isAdminByEmail && !isAdminByDb) {
      log.warn(`🛑 Forbidden homepage JSON write attempt by Email: ${clerkEmail}, ID: ${userId}`);
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Malformed JSON payload" }, { status: 400 });
    }

    const featuredProductsList = body.featured || body.featuredProducts || [];
    const fallbackUserStore = await findUserStore(userId);

    const syncResults = await upsertFeaturedProducts(featuredProductsList, fallbackUserStore?.id || null);

    let migratedBody = body;
    try {
      migratedBody = await migrateHeroSlideImages(body);
      migratedBody = await migrateAboutImages(migratedBody);
    } catch (uploadError) {
      const hasProfileImage = Object.values(body?.aboutPage || {}).some((group) => Array.isArray(group) && group.some((person) => isBase64Image(person?.image)));
      if (hasProfileImage) {
        return NextResponse.json({ error: "Profile image upload failed. Check ImageKit configuration and try again." }, { status: 502 });
      }
      log.error({ error: { message: uploadError.message, stack: uploadError.stack } }, "Failed to migrate hero slide base64 images to ImageKit — writing without migration");
    }

    const sanitizedBody = sanitizeHomepageConfig(migratedBody);

    if (sanitizedBody.aboutPage) await syncPublicProfile(sanitizedBody.aboutPage);

    const dirPath = path.dirname(DATA_PATH);
    try {
      await fs.mkdir(dirPath, { recursive: true });
      await fs.writeFile(DATA_PATH, JSON.stringify(sanitizedBody, null, 2), "utf8");
    } catch (fileError) {
      log.warn({ error: { message: fileError.message } }, "Homepage file write unavailable; continuing with Redis persistence");
    }

    log.info("Homepage configurations saved successfully");

    try {
      clearHomepageConfigCache();
      await redis.del("cache:homepage:config:v3");
      try {
        const { invalidateCacheTag } = await import('@/lib/cache');
        await invalidateCacheTag('cache:products:keys');
      } catch (e) {
        log.warn({ err: e.message }, 'Failed to invalidate product caches after homepage update');
      }
    } catch {}

    await redis.set("cache:homepage:config:v3", JSON.stringify(sanitizedBody));

    return NextResponse.json({ ok: true, synced: syncResults }, { status: 200 });
  } catch (error) {
    log.error({ error: { message: error.message, stack: error.stack } }, "CRITICAL HOMEPAGE JSON WRITE FAILURE");
    return NextResponse.json({ error: "Internal Server Error", details: error.message }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const clerkUser = await currentUser();
    const clerkEmail = clerkUser?.emailAddresses?.[0]?.emailAddress?.toLowerCase() || "";

    const adminEmail = (process.env.ADMIN_EMAIL || "").toLowerCase();
    const isAdminByEmail = adminEmail !== "" && clerkEmail === adminEmail;

    const user = await findUser(userId, { select: { role: true } }).catch(() => null);

    const isAdminByDb = user?.role === "ADMIN" || user?.role === "VENDOR";

    if (!isAdminByEmail && !isAdminByDb) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type");
    const targetId = searchParams.get("id");

    if (!type || !targetId) {
      return NextResponse.json({ error: "Missing type or id parameters" }, { status: 400 });
    }

    let currentData = {};
    try {
      const fileContent = await fs.readFile(DATA_PATH, "utf8");
      currentData = JSON.parse(fileContent);
    } catch {
      return NextResponse.json({ error: "Configuration map data file does not exist" }, { status: 404 });
    }

    if (type === "featured" || type === "featuredProducts") {
      const keyName = currentData.featured ? "featured" : "featuredProducts";
      if (Array.isArray(currentData[keyName])) {
        currentData[keyName] = currentData[keyName].filter((item) => String(item.id) !== String(targetId));
      }
    } else if (type === "bestSelling") {
      if (Array.isArray(currentData.bestSelling)) {
        currentData.bestSelling = currentData.bestSelling.filter((id) => String(id) !== String(targetId));
      }
    } else {
      return NextResponse.json({ error: "Unsupported view type categorization profile" }, { status: 400 });
    }

    const deleteResult = await deleteHomepageItem(type, targetId);

    await fs.writeFile(DATA_PATH, JSON.stringify(currentData, null, 2), "utf8");
    log.info({ type, productId: targetId }, "Dropped product from homepage config");

    try {
      clearHomepageConfigCache();
      await redis.del("cache:homepage:config:v3");
    } catch {}

    return NextResponse.json({ success: true, message: "Item cleared from file and database collections completely", deleted: deleteResult.deleted }, { status: 200 });
  } catch (error) {
    log.error({ error: { message: error.message, stack: error.stack } }, "HOMEPAGE DELETE ENDPOINT CRASHED");
    return NextResponse.json({ error: "Internal Server Error", details: error.message }, { status: 500 });
  }
}
