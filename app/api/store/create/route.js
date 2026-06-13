import prisma from "@/lib/prisma";
import { getAuth } from "@clerk/nextjs/server";
import imagekit from "@/configs/imageKit";
import { NextResponse } from "next/server";

// ── Helpers ──────────────────────────────────────────────
function sanitize(value) {
    if (typeof value !== 'string') return '';
    return value
        .replace(/[\u0000-\u001F\u007F]/g, '') // strip control chars
        .trim();
}

function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidPhone(phone) {
    return /^(\+254|254|07|01)\d{8,9}$/.test(phone.replace(/\s/g, ''));
}

// ── POST ─────────────────────────────────────────────────
export async function POST(request) {
    try {
        // Pass the raw request object directly to avoid Clerk runtime errors
        const { userId } = await getAuth(request);
        if (!userId) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        // ── Get and sanitize form data ──
        const formData = await request.formData();
        const rawImage = formData.get("image");

        const name        = sanitize(formData.get("name"));
        const description = sanitize(formData.get("description"));
        const email       = sanitize(formData.get("email"));     
        const address     = sanitize(formData.get("address"));
        const contact     = sanitize(formData.get("contact"));
        const username    = sanitize(formData.get("username")).toLowerCase();
        
        // 🏷️ ADDED: Extract and clean storeType form parameter (Default to GENERAL if omitted)
        const storeType   = sanitize(formData.get("storeType")) || "GENERAL";

        // ── Validation ──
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
            return NextResponse.json({ error: "Invalid contact number. Use Kenyan format e.g. 0719…" }, { status: 400 });
        }

        if (username.length < 3 || username.length > 30 || !/^[a-z0-9_]+$/.test(username)) {
            return NextResponse.json(
                { error: "Username must be 3-30 chars, lowercase letters, numbers or underscores only" },
                { status: 400 }
            );
        }

        // 🛡️ Ensure storeType matches Prisma schema enums safely before insertion
        if (!["GENERAL", "RENTALS"].includes(storeType)) {
            return NextResponse.json({ error: "Invalid business model configuration selected" }, { status: 400 });
        }

        // ── Ensure user exists ──
        let user = await prisma.user.findUnique({ where: { id: userId } });

        if (!user) {
            user = await prisma.user.create({
                data: {
                    id: userId,
                    email: email || "",
                    name: "Clerk User",
                    image: "",
                    role: "BUYER"
                }
            });
        }

        // ── Check duplicate store ──
        const existingStore = await prisma.store.findFirst({
            where: { userId }
        });

        if (existingStore) {
            return NextResponse.json({ status: existingStore.status });
        }

        // ── Check unique username ──
        const isUsernameTaken = await prisma.store.findFirst({
            where: { username }
        });

        if (isUsernameTaken) {
            return NextResponse.json({ error: "Username is already taken" }, { status: 400 });
        }

        // ── Upload image ──
        const buffer = Buffer.from(await rawImage.arrayBuffer());
        const response = await imagekit.upload({
            file: buffer,
            fileName: rawImage.name,
            folder: "logos"
        });

        const optimisedImage = imagekit.url({
            path: response.filePath,
            transformation: [
                { quality: "auto" },
                { format: "webp" },
                { width: "512" },
            ]
        });

        // ── Save to DB ──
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
                storeType, // 🏷️ SAVED: Sets category choice dynamically in PostgreSQL
            }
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

// ── GET ──────────────────────────────────────────────────
export async function GET(request) {
    try {
        const { userId } = await getAuth(request);

        if (!userId) {
            return NextResponse.json({ status: "not registered" }, { status: 200 });
        }

        const store = await prisma.store.findFirst({
            where: { userId }
        });

        if (store) {
            return NextResponse.json({ status: store.status });
        }

        let user = await prisma.user.findUnique({ where: { id: userId } });
        if (!user) {
            await prisma.user.create({
                data: {
                    id: userId,
                    email: "",
                    name: "Clerk User",
                    image: "",
                    role: "BUYER"
                }
            });
        }

        return NextResponse.json({ status: "not registered" });

    } catch (error) {
        console.error("🚨 Error checking store status:", error);
        return NextResponse.json({ error: "Internal Server Error", status: "error" }, { status: 500 });
    }
}