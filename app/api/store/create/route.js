import prisma from "@/lib/prisma";
import { auth, createClerkClient } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import logger from '@/lib/logger'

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

function trustedUploadUrl(value) {
	if (typeof value !== "string" || value.length > 2000) return "";
	try {
		const url = new URL(value);
		const configured = new URL(process.env.IMAGEKIT_URL_ENDPOINT);
		return url.protocol === "https:" && url.hostname === configured.hostname ? url.toString() : "";
	} catch { return ""; }
}

export async function POST(request) {
	try {
		const { userId } = await auth();
		if (!userId) {
			return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
		}

		const formData = await request.json();
		const logo = trustedUploadUrl(formData.logoUrl);
		const nationalIdFrontUrl = trustedUploadUrl(formData.nationalIdFrontUrl);
		const nationalIdBackUrl = trustedUploadUrl(formData.nationalIdBackUrl);
		const propertyPhotoUrl = trustedUploadUrl(formData.propertyPhotoUrl);
		const ownershipDocumentUrl = trustedUploadUrl(formData.ownershipDocumentUrl);
		const landlordFullName = sanitize(formData.landlordFullName);
		const nationalIdNumber = sanitize(formData.nationalIdNumber);
		const propertyName = sanitize(formData.propertyName);
		const ownershipDetails = sanitize(formData.ownershipDetails);
		const name = sanitize(formData.name);
		const description = sanitize(formData.description);
		const email = sanitize(formData.email);
		const address = sanitize(formData.address);
		const town = sanitize(formData.town);
		const city = sanitize(formData.city);
		const subCounty = sanitize(formData.subCounty);
		const contact = sanitize(formData.contact);
		const username = sanitize(formData.username);
		const storeType = sanitize(formData.storeType) || "GENERAL";

		if (!name || !description || !email || !address || !contact || !username || !town || !city || !subCounty || !logo) {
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
			if (!nationalIdFrontUrl || !nationalIdBackUrl || !propertyPhotoUrl || !ownershipDocumentUrl) return NextResponse.json({ error: "All verification documents must finish uploading" }, { status: 400 });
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
			log.error({ err: roleError }, "User profile creation failed");
			return NextResponse.json({ error: "Failed to create user profile" }, { status: 500 });
		}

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
				...(storeType === "RENTALS" ? {
				landlordVerification: {
					create: {
						landlordFullName,
						nationalIdNumber,
						propertyName,
						ownershipDetails,
						nationalIdFrontUrl,
						nationalIdBackUrl,
						propertyPhotoUrl,
						ownershipDocumentUrl,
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
			const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });
			await clerk.users.updateUser(userId, {
				publicMetadata: { role: "VENDOR" },
			});
		} catch (clerkError) {
			log.warn({ err: clerkError }, "Failed to update Clerk publicMetadata");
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
