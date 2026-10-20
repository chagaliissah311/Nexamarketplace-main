import prisma from "@/lib/prisma";

export const rentalWhere = Object.freeze({ category: "KENYAN_RENTAL_HOUSES" });

export function findRentalById(id, options = {}) {
  return prisma.product.findFirst({ where: { id, ...rentalWhere, accommodation: null }, ...options });
}

export function findRentals({ where = {}, skip = 0, take = 25, include, select }) {
  return prisma.product.findMany({
    where: { AND: [rentalWhere, where] }, skip, take,
    ...(include ? { include } : {}), ...(select ? { select } : {}),
    orderBy: { createdAt: "desc" },
  });
}

export function countRentals(where = {}) {
  return prisma.product.count({ where: { AND: [rentalWhere, where] } });
}
