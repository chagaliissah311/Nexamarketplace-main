import prisma from '@/lib/prisma'

export async function readAdminOrders({ cursor, take = 50, where = {} } = {}) {
  const resolvedTake = Math.min(Math.max(take, 1), 100)
  const rows = await prisma.order.findMany({
    where, take: resolvedTake + 1, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}), orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    include: { user: { select: { name: true, email: true } }, guestCheckout: { select: { name: true, email: true, phone: true } }, orderItems: { include: { product: { select: { name: true, images: true, category: true, type: true, storeId: true } } } } },
  })
  const hasMore = rows.length > resolvedTake
  if (hasMore) rows.pop()
  return { orders: rows, nextCursor: hasMore ? rows[resolvedTake - 1].id : null, hasMore, pageSize: resolvedTake }
}

export function writeOrderStatus(orderId, status) { return prisma.order.update({ where: { id: orderId }, data: { status } }) }

export async function readAdminServiceBookings({ cursor, take = 50 } = {}) {
  const resolvedTake = Math.min(Math.max(take, 1), 100)
  const rows = await prisma.serviceBooking.findMany({
    take: resolvedTake + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    include: {
      product: { select: { name: true, category: true } },
      store: { select: { name: true } },
      buyer: { select: { name: true, email: true } },
      seller: { select: { name: true } },
      payments: { select: { id: true, type: true, amount: true, status: true, payheroReference: true, providerReference: true, paidAt: true } },
    },
  })
  const hasMore = rows.length > resolvedTake
  if (hasMore) rows.pop()
  return { bookings: rows, nextCursor: hasMore ? rows[resolvedTake - 1].id : null, hasMore, pageSize: resolvedTake }
}
