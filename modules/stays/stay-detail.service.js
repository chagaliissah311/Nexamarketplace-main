import prisma from "@/lib/prisma.js";

export async function getStayDetailAvailability(productId, db = prisma) {
  const product = await db.product.findFirst({
    where: { id: productId, isAvailable: true, accommodation: { type: { in: ["SHORT_STAY", "HOTEL"] } } },
    include: {
      accommodation: {
        include: {
          units: {
            where: { isActive: true, ratePlan: { isNot: null } },
            include: { ratePlan: true },
            take: 20,
          },
        },
      },
    },
  });
  const units = product?.accommodation?.units || [];
  if (!product || !units.length) return null;
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 90);
  const unitIds = units.map(({ id }) => id);
  const [bookings, blocks] = await Promise.all([
    db.stayBooking.findMany({ where: { unitId: { in: unitIds }, status: { in: ["PENDING", "CONFIRMED"] }, checkIn: { lt: end }, checkOut: { gt: start } }, select: { unitId: true, checkIn: true, checkOut: true, rooms: true }, take: 2000 }),
    db.availabilityBlock.findMany({ where: { unitId: { in: unitIds }, checkIn: { lt: end }, checkOut: { gt: start } }, select: { unitId: true, checkIn: true, checkOut: true, quantity: true }, take: 2000 }),
  ]);
  return { product, units, bookings, blocks, calendarStart: start.toISOString().slice(0, 10) };
}
