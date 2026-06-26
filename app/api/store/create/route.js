import prisma from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import imagekit from "@/configs/imageKit";
import { NextResponse } from "next/server";
import logger from '@/lib/logger'

const log = logger.child({ route: '/api/store/create' })

function sanitize(value) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001F\u007F]/g, "").trim();
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidPhone(phone) {
  return /^(\+254|254|07|01)\d{8,9}$/.test(phone.replace(/\s/g, ""));
}

// 1. POST HANDLER — Submits Vendor Application and Elevates Privileges Atomically
export async function POST(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const formData = await request.formData();
    const rawImage = formData.get("image");

    const name = sanitize(formData.get("name"));
    const description = sanitize(formData.get("description"));
    const email = sanitize(formData.get("email"));
    const address = sanitize(formData.get("address"));
    const contact = sanitize(formData.get("contact"));
    const username = sanitize(formData.get("username")).toLowerCase();
    const storeType = sanitize(formData.get("storeType")) || "GENERAL";

    if (!name || !description || !email || !address || !contact || !username || !rawImage) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    if (name.length < 2 || name.length > 100) {
      return NextResponse.json({ error: "Store name must be 2–100 characters" }, { status: 400 });
    }

    if (!isValidEmail(email)) {
      return NextResponse.json({ error: "Invalid email address" }, { status: 400 });
    }

    if (!isValidPhone(contact)) {
      return NextResponse.json({ error: "Invalid contact number. Use Kenyan format e.g. 0719..." }, { status: 400 });
    }

    if (username.length < 3 || username.length > 30 || !/^[a-z0-9_]+$/.test(username)) {
      return NextResponse.json(
        { error: "Username must be 3-30 chars, lowercase letters, numbers or underscores only" },
        { status: 400 }
      );
    }

    if (!["GENERAL", "RENTALS"].includes(storeType)) {
      return NextResponse.json({ error: "Invalid business model configuration selected" }, { status: 400 });
    }

    const existingStore = await prisma.store.findFirst({ where: { userId } });
    if (existingStore) {
      return NextResponse.json({ status: existingStore.status }, { status: 200 });
    }

    const isUsernameTaken = await prisma.store.findFirst({ where: { username } });
    if (isUsernameTaken) {
      return NextResponse.json({ error: "Username is already taken" }, { status: 400 });
    }

    // Process Logo Image via ImageKit
    const buffer = Buffer.from(await rawImage.arrayBuffer());
    const response = await imagekit.upload({
      file: buffer,
      fileName: rawImage.name,
      folder: "logos",
    });

    const optimisedImage = imagekit.url({
      path: response.filePath,
      transformation: [{ quality: "auto" }, { format: "webp" }, { width: "512" }],
    });

    // Ensure the baseline user row exists in the database
    let user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      await prisma.user.create({
        data: {
          id: userId,
          email: email || "",
          name: "Clerk User",
          image: "",
          role: "VENDOR",
        },
      });
    }

    // ✅ FIXED: Execute Store Creation & Role Elevation inside an Atomic Transaction
    await prisma.$transaction([
      prisma.store.create({
        data: {
          userId,
          name,
          description,
          username,
          email,
          contact,
          address,
          logo: optimisedImage,
          storeType,
        },
      }),
      prisma.user.update({
        where: { id: userId },
        data: { role: "VENDOR" }, // Instantly upgrades pre-existing accounts to VENDOR status
      }),
    ]);

    return NextResponse.json(
      { message: "Application submitted successfully, waiting for approval" },
      { status: 201 }
    );
  } catch (error) {
    log.error({ err: error }, 'Store application submission failed');
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

// 2. GET HANDLER — Tracks Onboarding Registration States Dynamically
export async function GET(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ status: "not registered" }, { status: 200 });
    }

    const store = await prisma.store.findFirst({ where: { userId } });
    if (store) {
      return NextResponse.json({ status: store.status }, { status: 200 });
    }

    let user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      await prisma.user.create({
        data: {
          id: userId,
          email: "",
          name: "Clerk User",
          image: "",
          role: "VENDOR",
        },
      });
    }

    return NextResponse.json({ status: "not registered" }, { status: 200 });
  } catch (error) {
    log.error({ err: error }, 'Store status fetch failed');
    return NextResponse.json({ error: "Internal Server Error", status: "error" }, { status: 500 });
  }
}