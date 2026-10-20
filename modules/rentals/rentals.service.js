import { countRentals, findRentalById, findRentals } from "./rentals.repository.js";

export { findRentalById };

export async function listPublicRentals(page = 1, pageSize = 24) {
  const normalizedPage = Math.max(Number(page) || 1, 1);
  const normalizedSize = Math.min(Math.max(Number(pageSize) || 24, 1), 100);
  const where = { isAvailable: true, availabilityPaused: false, accommodation: null };
  const [rentals, total] = await Promise.all([
    findRentals({ where, skip: (normalizedPage - 1) * normalizedSize, take: normalizedSize + 1, include: { store: { select: { name: true } } } }),
    countRentals(where),
  ]);
  const hasMore = rentals.length > normalizedSize;
  if (hasMore) rentals.pop();
  return { rentals, page: normalizedPage, pageSize: normalizedSize, total, hasMore, totalPages: Math.ceil(total / normalizedSize) };
}
