import prisma from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import imagekit from "@/configs/imageKit";
import { uploadPdfToR2 } from "@/lib/r2";
import { NextResponse } from "next/server";
import logger from '@/lib/logger'
import { randomUUID } from "crypto";

const log = logger.child({ route: '/api/store/create' })

export const dynamic = 'force-dynamic';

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

function isFile(value) {
	return value && typeof value === "object" && typeof value.arrayBuffer === "function";
}

function validateFile(file, allowedTypes, maxSize) {
	if (!isFile(file) || !allowedTypes.includes(file.type) || file.size <= 0 || file.size > maxSize) {
		return false;
	}
	return true;
}

async function uploadImage(file, folder) {
	const response = await imagekit.upload({
		file: Buffer.from(await file.arrayBuffer()),
		fileName: `${randomUUID()}-${file.name}`,
		folder,
	});
	return imagekit.url({ path: response.filePath, transformation: [{ quality: "auto" }, { format: "webp" }, { width: "1200" }] });
}

export async function POST(request) {
	try {
		const { userId } = await auth();
		if (!userId) {
			return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
		}

		const formData = await request.formData();
		const rawImage = formData.get("image");
		const nationalIdFront = formData.get("nationalIdFront");
		const nationalIdBack = formData.get("nationalIdBack");
		const propertyPhoto = formData.get("propertyPhoto");
		const ownershipDocument = formData.get("ownershipDocument");
		const landlordFullName = sanitize(formData.get("landlordFullName"));
		const nationalIdNumber = sanitize(formData.get("nationalIdNumber"));
		const propertyName = sanitize(formData.get("propertyName"));
		const ownershipDetails = sanitize(formData.get("ownershipDetails"));
		const name = sanitize(formData.get("name"));
		const description = sanitize(formData.get("description"));
		const email = sanitize(formData.get("email"));
		const address = sanitize(formData.get("address"));
		const town = sanitize(formData.get("town"));
		const city = sanitize(formData.get("city"));
		const subCounty = sanitize(formData.get("subCounty"));
		const contact = sanitize(formData.get("contact"));
		const username = sanitize(formData.get("username"));
		const storeType = sanitize(formData.get("storeType")) || "GENERAL";

		if (!name || !description || !email || !address || !contact || !username || !town || !city || !subCounty || !rawImage) {
			return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
		}

		if (name.length < 2 || name.length > 100) {
			return NextResponse.json({ error: "Store name must be 2–100 characters" }, { status: 400 });
		}

		if (!isValidEmail(email)) {
			return NextResponse.json({ error: "Invalid email address" }, { status: 400 });
		}

		if (!isValidPhone(contact)) {
			return NextResponse.json(
				{ error: "Invalid contact number. Use Kenyan format e.g. 0719..." },
				{ status: 400 }
			);
		}

		if (username.length < 3 || username.length > 100) {
			return NextResponse.json(
				{ error: "Username must be 3-100 characters" },
				{ status: 400 }
			);
		}

		if (!["GENERAL", "RENTALS"].includes(storeType)) {
			return NextResponse.json(
				{ error: "Invalid business model configuration selected" },
				{ status: 400 }
			);
		}

		if (storeType === "RENTALS") {
			if (!landlordFullName || !nationalIdNumber || !propertyName || !ownershipDetails) {
				return NextResponse.json({ error: "Landlord and property details are required for rental stores" }, { status: 400 });
			}
			if (!validateFile(nationalIdFront, ["image/jpeg", "image/png", "image/webp"], 10 * 1024 * 1024) ||
				!validateFile(nationalIdBack, ["image/jpeg", "image/png", "image/webp"], 10 * 1024 * 1024) ||
				!validateFile(propertyPhoto, ["image/jpeg", "image/png", "image/webp"], 10 * 1024 * 1024)) {
				return NextResponse.json({ error: "Landlord ID front, ID back, and property photo are required images" }, { status: 400 });
			}
			if (!validateFile(ownershipDocument, ["application/pdf"], 15 * 1024 * 1024)) {
				return NextResponse.json({ error: "Property ownership document must be a PDF under 15 MB" }, { status: 400 });
			}
		}

		const existingStore = await prisma.store.findFirst({ where: { userId } });
		if (existingStore) {
			return NextResponse.json({ status: existingStore.status }, { status: 200 });
		}

		const isUsernameTaken = await prisma.store.findFirst({
			where: { username: { equals: username, mode: "insensitive" } },
		});
		if (isUsernameTaken) {
			return NextResponse.json({ error: "Username is already taken" }, { status: 400 });
		}

		let logo = "";
		try {
			const buffer = Buffer.from(await rawImage.arrayBuffer());
			const response = await imagekit.upload({
				file: buffer,
				fileName: rawImage.name,
				folder: "logos",
			});
			logo = imagekit.url({
				path: response.filePath,
				transformation: [{ quality: "auto" }, { format: "webp" }, { width: "512" }],
			});
		} catch (uploadError) {
			log.warn({ err: uploadError }, "ImageKit upload failed, using placeholder logo");
		}

		const verificationUploads = storeType === "RENTALS" ? await Promise.all([
			uploadImage(nationalIdFront, "landlord-verification/id"),
			uploadImage(nationalIdBack, "landlord-verification/id"),
			uploadImage(propertyPhoto, "landlord-verification/property"),
			uploadPdfToR2(Buffer.from(await ownershipDocument.arrayBuffer()), `landlord-verification/${userId}/${randomUUID()}.pdf`),
		]) : null;

		const createdStore = await prisma.store.create({
			data: {
				userId,
				name,
				description,
				username,
				email,
				contact,
				address,
				town,
				city,
				subCounty,
				logo: logo || "/placeholder.png",
				storeType,
				...(verificationUploads ? {
				landlordVerification: {
					create: {
						landlordFullName,
						nationalIdNumber,
						propertyName,
						ownershipDetails,
						nationalIdFrontUrl: verificationUploads[0],
						nationalIdBackUrl: verificationUploads[1],
						propertyPhotoUrl: verificationUploads[2],
						ownershipDocumentUrl: verificationUploads[3],
					},
				},
				} : {}),
			},
		});

		await prisma.vendorBalance.upsert({
			where: { userId },
			create: { userId, balance: 0, heldAmount: 0 },
			update: {},
		});

		try {
			await prisma.user.upsert({
				where: { id: userId },
				update: { role: "VENDOR" },
				create: {
					id: userId,
					email: email || "",
					name,
					image: logo || "",
					role: "VENDOR",
				},
			});
		} catch (roleError) {
			log.warn({ err: roleError }, "Role elevation failed, store still created");
		}

		return NextResponse.json(
			{ store: createdStore, message: "Application submitted successfully, waiting for approval" },
			{ status: 201 }
		);
	} catch (error) {
		log.error({ err: error }, "Store application submission failed");
		return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
	}
}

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
		log.error({ err: error }, "Store status fetch failed");
		return NextResponse.json({ error: "Internal Server Error", status: "error" }, { status: 500 });
	}
}
