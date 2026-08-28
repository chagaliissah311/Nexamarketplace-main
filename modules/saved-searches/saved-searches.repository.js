import prisma from "@/lib/prisma";

export function createSavedSearch(data) { return prisma.savedSearch.create({ data }); }
export function listSavedSearches(userId) {
  return prisma.savedSearch.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 50 });
}
export function deleteSavedSearch(id, userId) { return prisma.savedSearch.deleteMany({ where: { id, userId } }); }
