// Creator application service. Consumers import through modules/creators/index.js.
import prisma from "@/lib/prisma";
import { listCreatorApplications, moderateCreatorApplication } from "./creators.repository.js";

export function getCreatorApplicationsForAdmin() { return listCreatorApplications(); }
export function reviewCreatorApplication(id, status, reviewedBy) {
  if (!id || !["approved", "rejected", "pending"].includes(status)) throw new Error("Invalid application ID or status");
  return moderateCreatorApplication(id, status, reviewedBy);
}

function isDatabaseUnavailable(error) {
  const message = error?.message || "";
  return (
    error?.code === "ECONNREFUSED" ||
    error?.code === "P1001" ||
    message.includes("ECONNREFUSED") ||
    message.includes("connect") ||
    message.includes("database") ||
    message.includes("timeout")
  );
}

function isPrismaQueryError(error) {
  return Boolean(error?.code) || Boolean(error?.meta) || Boolean(error?.message);
}

export async function getApprovedCreators() {
  try {
    return await prisma.creatorApplication.findMany({
      where: {
        status: "approved",
        user: {
          store: { status: "approved", isActive: true },
        },
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        bio: true,
        portfolio: true,
        user: {
          select: {
            id: true,
            email: true,
            image: true,
            store: {
              select: {
                products: {
                  select: {
                    rating: {
                      select: { rating: true, review: true },
                    },
                  },
                },
              },
            },
          },
        },
        createdAt: true,
      },
    });
  } catch (error) {
    if (isDatabaseUnavailable(error) || isPrismaQueryError(error)) {
      console.warn("Falling back to empty creators list because creator data is unavailable:", error?.message || error);
      return [];
    }

    throw error;
  }
}

export async function getApprovedCreatorById(id) {
  try {
    return await prisma.creatorApplication.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            image: true,
            store: {
              select: {
                status: true,
                isActive: true,
                products: {
                  select: {
                    id: true,
                    name: true,
                    rating: {
                      select: {
                        rating: true,
                        review: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });
  } catch (error) {
    if (isDatabaseUnavailable(error) || isPrismaQueryError(error)) {
      console.warn("Falling back to null creator detail because creator data is unavailable:", error?.message || error);
      return null;
    }

    throw error;
  }
}
