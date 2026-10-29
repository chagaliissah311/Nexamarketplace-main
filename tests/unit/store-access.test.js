import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ default: {} }));

const ownerStore = {
  id: "general-1",
  userId: "vendor-1",
  name: "General Store",
  storeType: "GENERAL",
  status: "approved",
  isActive: true,
};
const landlordStore = {
  id: "landlord-1",
  userId: "landlord-1",
  name: "Landlord Store",
  storeType: "RENTALS",
  status: "approved",
  isActive: true,
};

import {
  findAccessibleStore,
  getCurrentAccessibleStore,
  listAccessibleStores,
} from "@/modules/stores";

function fakeDb({ access = null, stores = [ownerStore] } = {}) {
  return {
    store: {
      findFirst: vi.fn(async ({ where }) => where.userId === ownerStore.userId && where.id === ownerStore.id ? ownerStore : null),
      findMany: vi.fn(async () => stores),
    },
    storeAccess: {
      findFirst: vi.fn(async () => access),
    },
  };
}

describe("vendor store access", () => {
  beforeEach(() => vi.clearAllMocks());

  it("keeps a single-store vendor on the existing experience", async () => {
    const db = fakeDb();
    const stores = await listAccessibleStores("vendor-1", db);

    expect(stores).toEqual([ownerStore]);
    expect(stores).toHaveLength(1);
  });

  it("lists the owner's store and an explicitly granted landlord store", async () => {
    const db = fakeDb({ stores: [ownerStore, landlordStore] });
    const stores = await listAccessibleStores("vendor-1", db);

    expect(stores.map(({ id }) => id)).toEqual(["general-1", "landlord-1"]);
  });

  it("requires a live membership and a verified active landlord store", async () => {
    const db = fakeDb({ access: { store: landlordStore } });
    const result = await findAccessibleStore("vendor-1", "landlord-1", db);

    expect(result).toEqual(landlordStore);
    expect(db.storeAccess.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        userId: "vendor-1",
        storeId: "landlord-1",
        revokedAt: null,
        user: { is: { role: "VENDOR" } },
        store: expect.objectContaining({
          storeType: "RENTALS",
          status: "approved",
          isActive: true,
          landlordVerification: { is: { status: "approved" } },
        }),
      }),
    }));
  });

  it("denies forged IDs and vendors without landlord approval", async () => {
    const db = fakeDb();
    expect(await findAccessibleStore("vendor-1", "another-vendor-store", db)).toBeNull();
    expect(db.storeAccess.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ userId: "vendor-1", storeId: "another-vendor-store", revokedAt: null }),
    }));
  });

  it("does not use a revoked remembered store", async () => {
    const db = fakeDb();
    const request = new Request("https://example.test/api/store/active", {
      headers: { cookie: "vendor_active_store=landlord-1" },
    });

    await expect(getCurrentAccessibleStore("vendor-1", request, db)).resolves.toBeNull();
    expect(db.storeAccess.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ storeId: "landlord-1", revokedAt: null }),
    }));
  });

  it("does not fall back when a client explicitly requests an unauthorized store", async () => {
    const db = fakeDb();
    const request = new Request("https://example.test/api/store/products?storeId=another-vendor-store");

    await expect(getCurrentAccessibleStore("vendor-1", request, db)).resolves.toBeNull();
  });
});
