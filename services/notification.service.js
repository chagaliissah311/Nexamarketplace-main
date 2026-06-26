import prisma from "@/lib/prisma";

export async function createNotification({ userId, type, title, body }) {
  const validTypes = ["ORDER_PLACED", "ORDER_COMPLETED", "ORDER_CANCELLED", "PAYOUT_SENT", "REVIEW_RECEIVED"];
  if (!type || !validTypes.includes(type)) throw new Error(`type must be one of: ${validTypes.join(", ")}`);

  return prisma.notification.create({
    data: {
      userId,
      type,
      title: title || type,
      body,
    },
  });
}
