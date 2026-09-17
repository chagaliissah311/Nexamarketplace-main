import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ default: { auditionApplication: { findMany: vi.fn() } } }));
vi.mock("@/modules/entertainment", () => ({ createOrganizerEvent: vi.fn(), deleteOrganizerEvent: vi.fn() }));
vi.mock("@clerk/nextjs/server", () => ({ auth: vi.fn(), currentUser: vi.fn() }));

import prisma from "@/lib/prisma";
import { auth, currentUser } from "@clerk/nextjs/server";
import { getMyAuditionApplications } from "@/modules/auditions";
import { GET } from "@/app/api/auditions/applications/route";

beforeEach(() => { vi.resetAllMocks(); prisma.auditionApplication.findMany.mockResolvedValue([]); });

describe("private audition tracking", () => {
  it("rejects anonymous access before querying applications", async () => {
    auth.mockResolvedValue({ userId: null });
    expect((await GET()).status).toBe(401);
    expect(prisma.auditionApplication.findMany).not.toHaveBeenCalled();
    expect(() => getMyAuditionApplications(null)).toThrow("UNAUTHORIZED");
  });

  it("only uses verified provider emails and restricts email matches to guest applications", async () => {
    auth.mockResolvedValue({ userId: "user-1" });
    currentUser.mockResolvedValue({ emailAddresses: [
      { emailAddress: "Performer@example.com", verification: { status: "verified" } },
      { emailAddress: "someone@example.com", verification: { status: "unverified" } },
    ] });
    prisma.auditionApplication.findMany.mockResolvedValue([{ id: "application", status: "SHORTLISTED" }]);
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.json()).toEqual({ applications: [{ id: "application", status: "SHORTLISTED" }] });
    expect(prisma.auditionApplication.findMany.mock.calls[0][0].where).toEqual({ OR: [
      { userId: "user-1" }, { userId: null, applicantEmail: { in: ["performer@example.com"], mode: "insensitive" } },
    ] });
  });

  it("limits accounts without verified emails to their own user ID", async () => {
    await getMyAuditionApplications("user-2");
    expect(prisma.auditionApplication.findMany.mock.calls[0][0].where).toEqual({ OR: [{ userId: "user-2" }] });
  });

  it("returns a retryable error when loading fails", async () => {
    auth.mockResolvedValue({ userId: "user-1" });
    currentUser.mockRejectedValue(new Error("unavailable"));
    expect((await GET()).status).toBe(500);
  });
});
