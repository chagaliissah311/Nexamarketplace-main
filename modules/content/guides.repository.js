import prisma from "@/lib/prisma";

export function findGuideResource(slug) { return prisma.resource.findFirst({ where: { tags: { has: slug } } }); }
export function createGuideResource(data) { return prisma.resource.create({ data }); }
export function updateGuideResource(id, data) { return prisma.resource.update({ where: { id }, data }); }
export function listGuideResources() { return prisma.resource.findMany({ where: { tags: { isEmpty: false } }, orderBy: { createdAt: "desc" } }); }
