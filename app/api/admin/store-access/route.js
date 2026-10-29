import { requireAdmin } from "@/lib/adminAuth";
import { NextResponse } from "next/server";
import { getAdminStoreAccess, grantLandlordStoreAccess, revokeLandlordStoreAccess } from "@/modules/stores";

export const dynamic = "force-dynamic";

async function adminUser(request) {
  const result = await requireAdmin(request);
  return result.authorized ? result : null;
}

export async function GET(request) {
  const admin = await adminUser(request);
  if (!admin) return NextResponse.json({ error: "Admin authorization required" }, { status: 403 });
  const storeId = new URL(request.url).searchParams.get("storeId");
  if (!storeId) return NextResponse.json({ error: "storeId is required" }, { status: 400 });

  const access = await getAdminStoreAccess(storeId);
  if (!access) return NextResponse.json({ error: "Landlord store not found" }, { status: 404 });
  return NextResponse.json({ access }, {
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function POST(request) {
  const admin = await adminUser(request);
  if (!admin) return NextResponse.json({ error: "Admin authorization required" }, { status: 403 });

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const storeId = typeof body?.storeId === "string" ? body.storeId.trim() : "";
  const email = typeof body?.vendorEmail === "string" ? body.vendorEmail.trim().toLowerCase() : "";
  if (!storeId || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "A landlord store and valid vendor email are required" }, { status: 400 });
  }

  try {
    const access = await grantLandlordStoreAccess(storeId, email, admin.userId);
    return NextResponse.json({ access }, { status: 201 });
  } catch (error) {
    if (error.message === "STORE_NOT_SHAREABLE") {
      return NextResponse.json({ error: "Only active, verified landlord stores can be shared" }, { status: 409 });
    }
    if (error.message === "VENDOR_NOT_FOUND") {
      return NextResponse.json({ error: "No vendor account found for that email" }, { status: 404 });
    }
    if (error.message === "STORE_OWNER_ALREADY_HAS_ACCESS") {
      return NextResponse.json({ error: "The store owner already has access" }, { status: 409 });
    }
    throw error;
  }
}

export async function DELETE(request) {
  const admin = await adminUser(request);
  if (!admin) return NextResponse.json({ error: "Admin authorization required" }, { status: 403 });

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const accessId = typeof body?.accessId === "string" ? body.accessId.trim() : "";
  if (!accessId) return NextResponse.json({ error: "accessId is required" }, { status: 400 });

  const result = await revokeLandlordStoreAccess(accessId, admin.userId);
  if (!result.count) return NextResponse.json({ error: "Active store access not found" }, { status: 404 });
  return NextResponse.json({ revoked: true });
}
