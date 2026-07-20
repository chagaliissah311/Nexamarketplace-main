import dotenv from 'dotenv'
dotenv.config()

import prisma from '../lib/prisma.js'

async function run() {
  const now = new Date()
  console.log('Running expireUnpaidMpesaOrders at', now.toISOString())

  const expiredOrders = await prisma.order.findMany({
    where: {
      paymentMethod: 'MPESA',
      isPaid: false,
      paymentExpiresAt: { lt: now },
      status: { in: ['ORDER_PLACED', 'BOOKING_REQUESTED', 'VIEWING_SCHEDULED'] },
    },
    include: { bookingSlots: true }
  })

  if (expiredOrders.length === 0) {
    console.log('No expired MPESA orders found')
    await prisma.$disconnect()
    return
  }

  const expiredOrderIds = expiredOrders.map(o => o.id)
  console.log('Expiring orders:', expiredOrderIds)

  try {
    await prisma.$transaction(async (tx) => {
      await tx.order.updateMany({ where: { id: { in: expiredOrderIds } }, data: { status: 'EXPIRED' } })
      await tx.bookingSlot.updateMany({ where: { orderId: { in: expiredOrderIds }, status: 'PENDING' }, data: { status: 'CANCELLED' } })
    })
    console.log(`Expired ${expiredOrderIds.length} orders and cancelled booking slots`)
  } catch (err) {
    console.error('Failed to expire orders', err)
  } finally {
    await prisma.$disconnect()
  }
}

run().catch(err => {
  console.error(err)
  process.exit(1)
})
