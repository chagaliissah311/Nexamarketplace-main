import prisma from "./prisma";
import { createClerkClient } from "@clerk/nextjs/server";

export async function ensureAuthenticatedUser(userId) {
  if (!userId) return null;

  const existingUser = await prisma.user.findUnique({ where: { id: userId } });
  if (existingUser) return existingUser;

  let clerkUser = null;
  try {
    if (!process.env.CLERK_SECRET_KEY) {
      throw new Error("Missing CLERK_SECRET_KEY");
    }
    const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });
    clerkUser = await clerk.users.getUser(userId);
  } catch (error) {
    // Fallback to lightweight placeholder if Clerk lookup fails.
  }

  const email =
    clerkUser?.primaryEmailAddress?.emailAddress ||
    clerkUser?.emailAddresses?.[0]?.emailAddress ||
    `${userId}@clerk.local`;
  const normalizedEmail = String(email).trim().toLowerCase();
  const name =
    clerkUser?.fullName ||
    [clerkUser?.firstName, clerkUser?.lastName].filter(Boolean).join(" ").trim() ||
    clerkUser?.username ||
    "Clerk User";
  const image = clerkUser?.imageUrl || clerkUser?.profileImageUrl || "";
  const adminEmail = (process.env.ADMIN_EMAIL || "").toLowerCase();
  const role = normalizedEmail === adminEmail ? "ADMIN" : "BUYER";

  return prisma.user.upsert({
    where: { id: userId },
    update: {
      email: normalizedEmail,
      name,
      image,
    },
    create: {
      id: userId,
      email: normalizedEmail,
      name,
      image,
      role,
    },
  });
}
