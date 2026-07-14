import prisma from "@/lib/prisma";

export async function getApprovedCreators() {
  return prisma.creatorApplication.findMany({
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
}

export async function getApprovedCreatorById(id) {
  return prisma.creatorApplication.findUnique({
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
}
