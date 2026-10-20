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
  const fallbackEmail = `${userId}@clerk.local`;
  const emailOwner = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true },
  });
  const safeEmail = emailOwner && emailOwner.id !== userId
    ? fallbackEmail
    : normalizedEmail;
  const name =
    clerkUser?.fullName ||
    [clerkUser?.firstName, clerkUser?.lastName].filter(Boolean).join(" ").trim() ||
    clerkUser?.username ||
    "Clerk User";
  const image = clerkUser?.imageUrl || clerkUser?.profileImageUrl || "";
  const adminEmail = (process.env.ADMIN_EMAIL || "").toLowerCase();
  const role = safeEmail === adminEmail ? "ADMIN" : "BUYER";

  const upsertUser = (userEmail) => prisma.user.upsert({
    where: { id: userId },
    update: {
      email: userEmail,
      name,
      image,
    },
    create: {
      id: userId,
      email: userEmail,
      name,
      image,
      role: userEmail === safeEmail ? role : "BUYER",
    },
  });

  try {
    return await upsertUser(safeEmail);
  } catch (error) {
    if (error?.code !== "P2002" || safeEmail === fallbackEmail) throw error;
    return upsertUser(fallbackEmail);
  }
}
