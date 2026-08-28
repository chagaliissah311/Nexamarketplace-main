// Guide content service. Consumers import through modules/content/index.js.
import prisma from "@/lib/prisma";
import { createGuideResource, findGuideResource, listGuideResources, updateGuideResource } from "./guides.repository.js";

export async function findGuideBySlug(slug) {
  if (!slug) return null;

  return prisma.resource.findFirst({
    where: { tags: { has: slug } },
  });
}

export async function saveGuide({ slug, title, content, url, authorId }) {
  const existing = await findGuideResource(slug);
  if (existing) return updateGuideResource(existing.id, {
    title: title || existing.title, content: content || existing.content,
    url: url || existing.url, tags: existing.tags?.length ? existing.tags : [slug], authorId,
  });
  return createGuideResource({ title: title || slug.replace(/-/g, " "), content: content || null, url, tags: [slug], authorId });
}
export function listGuidesForAdmin() { return listGuideResources(); }
