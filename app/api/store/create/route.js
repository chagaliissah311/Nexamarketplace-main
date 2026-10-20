import { auth, createClerkClient } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import logger from '@/lib/logger'
import { getStoreRegistrationStatus, submitStoreApplication } from "@/modules/stores";
import imagekit from "@/configs/imageKit";
import { validateStoreIdentityPhotos } from "@/lib/storeIdentityPhotos";
import { ensureAuthenticatedUser } from "@/lib/ensureAuthenticatedUser";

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
		const username = sanitize(formData.username).toLowerCase();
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

		let identityPhotos;
		if (storeType === "GENERAL") {
			try {
				identityPhotos = await validateStoreIdentityPhotos(formData.identityPhotos, userId, (id) => imagekit.getFileDetails(id));
			} catch {
				return NextResponse.json({ error: "Upload a camera face photo and separate ID front and back photos (private JPG, PNG or WebP, up to 5 MB each)" }, { status: 400 });
			}
		}
		let application;
		try {
			// Create the local account from its Clerk identity first. The submitted
			// store contact email is business data and may belong to another user.
			await ensureAuthenticatedUser(userId);
			application = await submitStoreApplication(userId, {
				name, description, username, email, contact, address, town, city, subCounty, logo, storeType,
				identityPhotos,
				landlordVerification: storeType === "RENTALS" ? {
					landlordFullName, nationalIdNumber, propertyName, ownershipDetails,
					nationalIdFrontUrl, nationalIdBackUrl, propertyPhotoUrl, ownershipDocumentUrl,
				} : null,
			});
		} catch (error) {
			const uniqueTarget = Array.isArray(error?.meta?.target) ? error.meta.target : [];
			if (error.message === "USERNAME_TAKEN" || (error?.code === "P2002" && uniqueTarget.includes("username"))) {
				return NextResponse.json({ error: "Username is already taken" }, { status: 400 });
			}
			throw error;
		}
		if (application.existing) return NextResponse.json({ status: application.store.status }, { status: 200 });
		const createdStore = application.store;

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

		return NextResponse.json({ status: await getStoreRegistrationStatus(userId) }, { status: 200 });
	} catch (error) {
		log.error({ err: error }, "Store status fetch failed");
		return NextResponse.json({ error: "Internal Server Error", status: "error" }, { status: 500 });
	}
}
