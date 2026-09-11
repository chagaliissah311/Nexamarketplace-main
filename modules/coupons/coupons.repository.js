import prisma from "@/lib/prisma";
export const findCoupon = (code) => prisma.coupon.findUnique({ where: { code } });
export const findPreviousOrder = (userId) => prisma.order.findFirst({ where: { userId }, select: { id: true } });
export const findActiveMembership = (userId) => {
  if (!prisma.userSubscription?.findFirst) {
    throw new Error("COUPON_MEMBERSHIP_UNAVAILABLE");
  }
  return prisma.userSubscription.findFirst({ where: { userId, status: "ACTIVE", OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }] }, select: { id: true } });
};
export const findCoupons = () => prisma.coupon.findMany({ orderBy: { createdAt: "desc" } });
export const insertCoupon = (data) => prisma.coupon.create({ data });
export const removeCoupon = (code) => prisma.coupon.deleteMany({ where: { code } });
