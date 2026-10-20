import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  createClerkClient: vi.fn(),
  ensureAuthenticatedUser: vi.fn(),
  submitStoreApplication: vi.fn(),
  validateStoreIdentityPhotos: vi.fn(),
  getFileDetails: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: mocks.auth,
  createClerkClient: mocks.createClerkClient,
}));
vi.mock("@/lib/ensureAuthenticatedUser", () => ({
  ensureAuthenticatedUser: mocks.ensureAuthenticatedUser,
}));
vi.mock("@/modules/stores", () => ({
  getStoreRegistrationStatus: vi.fn(),
  submitStoreApplication: mocks.submitStoreApplication,
}));
vi.mock("@/lib/storeIdentityPhotos", () => ({
  validateStoreIdentityPhotos: mocks.validateStoreIdentityPhotos,
}));
vi.mock("@/configs/imageKit", () => ({
  default: { getFileDetails: mocks.getFileDetails },
}));
vi.mock("@/lib/logger", () => ({
  default: { child: () => ({ warn: vi.fn(), error: vi.fn() }) },
}));

let POST;

function makeRequest(storeType) {
  return new Request("https://example.test/api/store/create", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Example Store",
      username: "example-store",
      description: "A test store",
      email: "contact@example.test",
      contact: "0712345678",
      address: "123 Test Road",
      town: "Nairobi",
      city: "Nairobi",
      subCounty: "Westlands",
      storeType,
      logoUrl: "https://ik.imagekit.io/test/logo.png",
      ...(storeType === "GENERAL"
        ? { identityPhotos: { face: {}, front: {}, back: {} } }
        : {
          landlordFullName: "Test Landlord",
          nationalIdNumber: "12345678",
          propertyName: "Test Property",
          ownershipDetails: "Owner",
          nationalIdFrontUrl: "https://ik.imagekit.io/test/id-front.png",
          nationalIdBackUrl: "https://ik.imagekit.io/test/id-back.png",
          propertyPhotoUrl: "https://ik.imagekit.io/test/property.png",
          ownershipDocumentUrl: "https://ik.imagekit.io/test/ownership.png",
        }),
    }),
  });
}

beforeEach(async () => {
  vi.resetModules();
  ({ POST } = await import("@/app/api/store/create/route.js"));
  vi.clearAllMocks();
  vi.stubEnv("IMAGEKIT_URL_ENDPOINT", "https://ik.imagekit.io/test");
  vi.stubEnv("CLERK_SECRET_KEY", "test-key");
  mocks.auth.mockResolvedValue({ userId: "clerk-user-1" });
  mocks.ensureAuthenticatedUser.mockResolvedValue({ id: "clerk-user-1" });
  mocks.createClerkClient.mockReturnValue({ users: { updateUser: vi.fn().mockResolvedValue(undefined) } });
  mocks.submitStoreApplication.mockResolvedValue({
    existing: false,
    store: { id: "store-1", status: "pending" },
  });
  mocks.validateStoreIdentityPhotos.mockResolvedValue({ face: {}, front: {}, back: {} });
});

afterEach(() => vi.unstubAllEnvs());

describe("store application creation", () => {
  it.each(["GENERAL", "RENTALS"])("ensures the Clerk user exists before creating a %s application", async (storeType) => {
    const response = await POST(makeRequest(storeType));

    expect(response.status).toBe(201);
    expect(mocks.ensureAuthenticatedUser).toHaveBeenCalledWith("clerk-user-1");
    expect(mocks.ensureAuthenticatedUser.mock.invocationCallOrder[0])
      .toBeLessThan(mocks.submitStoreApplication.mock.invocationCallOrder[0]);
  });
});
