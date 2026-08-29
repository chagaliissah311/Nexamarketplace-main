import prisma from "@/lib/prisma";

export const upsertSubscriber = (email) => prisma.newsletterSubscriber.upsert({ where: { email }, update: {}, create: { email } });
export const findSubscriber = (email) => prisma.newsletterSubscriber.findUnique({ where: { email }, select: { email: true } });
export const insertSubscriber = (email) => prisma.newsletterSubscriber.create({ data: { email } });
export const findSubscribers = () => prisma.newsletterSubscriber.findMany({ orderBy: { createdAt: "desc" } });
export const deleteSubscriber = (email) => prisma.newsletterSubscriber.delete({ where: { email } });
