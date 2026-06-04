import prisma from "@/lib/prisma";

const authSeller = async (userId) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { store: true },
    });

    // Safety check: If no user is found in the DB at all
    if (!user) return false;

    // Strict check: Must have a store AND the status must be exactly "approved"
    if (user.store && user.store.status === "approved") {
      return user.store.id;
    }

    // Explicitly fallback to false for ANY other state (pending, rejected, no store)
    return false;

  } catch (error) {
    console.error(error);
    return false;
  }
};