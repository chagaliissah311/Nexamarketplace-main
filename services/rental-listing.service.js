import prisma from "@/lib/prisma";

export async function findPublicRentals(page = 1, pageSize = 24) {
  const skip = (page - 1) * pageSize;
  const where = { category: "KENYAN_RENTAL_HOUSES", isAvailable: true };

  const [rentals, total] = await Promise.all([
    prisma.product.findMany({
      where, skip, take: pageSize + 1,
      include: { store: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.product.count({ where }),
  ]);

  const hasMore = rentals.length > pageSize;
  if (hasMore) rentals.pop();

  return { rentals, page, pageSize, total, hasMore, totalPages: Math.ceil(total / pageSize) };
}
