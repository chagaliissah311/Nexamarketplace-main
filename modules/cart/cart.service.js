// Cart application service. Consumers import through modules/cart/index.js.
import prisma from "@/lib/prisma";

export async function getCartItems(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { cart: true },
  });
  if (!user?.cart) return [];
  return Object.entries(user.cart).map(([productId, quantity]) => ({
    productId,
    quantity: Number(quantity) || 1,
  }));
}

export async function clearCart(userId) {
  return prisma.user.update({
    where: { id: userId },
    data: { cart: {} },
  });
}
