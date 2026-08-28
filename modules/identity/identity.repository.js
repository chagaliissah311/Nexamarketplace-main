import prisma from "@/lib/prisma";

export function findUser(id, options = {}) { return prisma.user.findUnique({ where: { id }, ...options }); }
export function upsertUser(id, data) { return prisma.user.upsert({ where: { id }, create: { id, ...data }, update: data }); }
export function updateUser(id, data) { return prisma.user.update({ where: { id }, data }); }
