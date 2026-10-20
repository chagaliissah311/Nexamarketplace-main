import { NextResponse } from "next/server";
import prisma from "@/lib/prisma.js";

export const dynamic = "force-dynamic";

export async function GET(_request, { params }) {
  const { productId } = await params;
  const product = await prisma.product.findFirst({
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
  if (!product || !units.length) return NextResponse.json({ error: "Stay not found" }, { status: 404 });
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 90);
  const unitIds = units.map(({ id }) => id);
  const [bookings, blocks] = await Promise.all([
    prisma.stayBooking.findMany({ where: { unitId: { in: unitIds }, status: { in: ["PENDING", "CONFIRMED"] }, checkIn: { lt: end }, checkOut: { gt: start } }, select: { unitId: true, checkIn: true, checkOut: true, rooms: true }, take: 2000 }),
    prisma.availabilityBlock.findMany({ where: { unitId: { in: unitIds }, checkIn: { lt: end }, checkOut: { gt: start } }, select: { unitId: true, checkIn: true, checkOut: true, quantity: true }, take: 2000 }),
  ]);
  return NextResponse.json({ product, units, bookings, blocks, calendarStart: start.toISOString().slice(0, 10) });
}
