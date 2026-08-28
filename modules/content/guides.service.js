// Guide content service. Consumers import through modules/content/index.js.
import prisma from "@/lib/prisma";

export async function findGuideBySlug(slug) {
  if (!slug) return null;

  return prisma.resource.findFirst({
    where: { tags: { has: slug } },
  });
}
