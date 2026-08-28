import prisma from "@/lib/prisma";
const user = { select: { id: true, name: true, image: true } };
export const findComments = (where, take) => prisma.fanComment.findMany({ where, orderBy: { createdAt: "desc" }, include: { user }, take });
export const insertComment = (data) => prisma.fanComment.create({ data, include: { user } });
