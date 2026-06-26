import prisma from "@/lib/prisma";
import logger from '@/lib/logger'

const log = logger.child({ module: 'authSeller' })

const authSeller = async (userId) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { store: true },
    });

    if (!user) return false;

    if (user.store && user.store.status === "approved") {
      return user.store.id;
    }

    return false;

  } catch (error) {
    log.error({ err: error, userId }, 'authSeller failed');
    return false;
  }
};