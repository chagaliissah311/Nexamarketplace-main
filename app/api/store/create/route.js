import prisma from "@/lib/prisma";
import { getAuth } from "@clerk/nextjs/server";
import imagekit from "@/configs/imageKit";
import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/ratelimit";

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

export async function POST(request) {
  try {
    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = checkRateLimit(`store-create:${ip}`, 5, 3600000);
    if (!limit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const { userId } = await getAuth(request);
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

    let user = await prisma.user.findUnique({ where: { id: userId } });

    if (!user) {
      user = await prisma.user.create({
        data: {
          id: userId,
          email: email || "",
          name: "Clerk User",
          image: "",
          role: "BUYER",
        },
      });
    }

    const existingStore = await prisma.store.findFirst({ where: { userId } });

    if (existingStore) {
      return NextResponse.json({ status: existingStore.status }, { status: 200 });
    }

    const isUsernameTaken = await prisma.store.findFirst({ where: { username } });

    if (isUsernameTaken) {
      return NextResponse.json({ error: "Username is already taken" }, { status: 400 });
    }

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

    await prisma.store.create({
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
    });

    return NextResponse.json(
      { message: "Application submitted successfully, waiting for approval" },
      { status: 201 }
    );
  } catch (error) {
    console.error("🚨 Error creating store:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function GET(request) {
  try {
    const { userId } = await getAuth(request);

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
          role: "BUYER",
        },
      });
    }

    return NextResponse.json({ status: "not registered" }, { status: 200 });
  } catch (error) {
    console.error("🚨 Error checking store status:", error);
    return NextResponse.json({ error: "Internal Server Error", status: "error" }, { status: 500 });
  }
}
