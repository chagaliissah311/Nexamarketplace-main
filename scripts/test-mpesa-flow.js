import dotenv from 'dotenv'
dotenv.config()

import prisma from '../lib/prisma.js'

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || `http://localhost:${process.env.PORT || 3000}`
const INTERNAL_SERVICE_SECRET = (process.env.INTERNAL_SERVICE_SECRET || '').trim()

function parseArgs() {
  const args = process.argv.slice(2)
  const parsed = args.reduce((acc, raw) => {
    const [key, value] = raw.split('=')
    const normalized = key.replace(/^--/, '')
    acc[normalized] = value === undefined ? true : value
    return acc
  }, {})

  return {
    noDb: parsed['no-db'] || parsed['no_db'] || false,
    orderId: parsed['order-id'] || parsed['order_id'] || process.env.NO_DB_ORDER_ID,
    userId: parsed['user-id'] || parsed['user_id'] || process.env.NO_DB_USER_ID,
    amount: parsed['amount'] || process.env.NO_DB_AMOUNT || '100',
    phone: parsed['phone'] || process.env.NO_DB_PHONE || process.env.TEST_MPESA_PHONE || '254700000000',
    help: parsed['help'] || parsed['h'] || false,
  }
}

function printHelp() {
  console.log(`
Usage: node scripts/test-mpesa-flow.js [--no-db] [--order-id=<orderId>] [--user-id=<buyerUserId>] [--amount=<amount>] [--phone=<phone>]

Modes:
  default      Create a temporary test order and booking slot from the local DB, then exercise /api/stkpush and /api/mpesa-callback.
  --no-db      Skip local DB setup and only exercise the MPESA API path. Requires --order-id and --user-id.

Example:
  node scripts/test-mpesa-flow.js --no-db --order-id=order_123 --user-id=user_456 --amount=100 --phone=254700000000

Environment variables supported:
  INTERNAL_SERVICE_SECRET, NEXT_PUBLIC_BASE_URL, TEST_MPESA_PHONE,
  NO_DB_ORDER_ID, NO_DB_USER_ID, NO_DB_AMOUNT, NO_DB_PHONE
`)
}

async function ensurePrereqs() {
  const anyUser = await prisma.user.findFirst()
  const anyStore = await prisma.store.findFirst()
  if (!anyUser || !anyStore) {
    console.error('No users or stores found in DB. Seed data is required to run this script.')
    process.exit(1)
  }

  const product = await prisma.product.findFirst({ where: { storeId: anyStore.id } })
  if (!product) {
    console.error('No product found for the first store. Create a product linked to a store before running the test.')
    process.exit(1)
  }

  return { user: anyUser, store: anyStore, product }
}

async function runDbMode() {
  const { user, store, product } = await ensurePrereqs()
  console.log('Using buyer:', user.id, 'store:', store.id, 'product:', product.id)

  const total = 100
  const mpesaPhone = process.env.TEST_MPESA_PHONE || '254700000000'

  const createdOrder = await prisma.order.create({
    data: {
      userId: user.id,
      storeId: store.id,
      total,
      status: 'VIEWING_SCHEDULED',
      paymentMethod: 'MPESA',
      mpesaPhone,
      orderItems: { create: { productId: product.id, quantity: 1, price: total } },
    }
  })

  console.log('Created order', createdOrder.id)

  const slot = await prisma.bookingSlot.create({
    data: {
      productId: product.id,
      orderId: createdOrder.id,
      buyerId: user.id,
      startDate: new Date(Date.now() + 3600 * 1000),
      endDate: new Date(Date.now() + 2 * 3600 * 1000),
      status: 'CONFIRMED',
      note: 'Automated test slot',
    }
  })

  console.log('Created booking slot', slot.id)

  await prisma.order.update({ where: { id: createdOrder.id }, data: { status: 'VIEWING_COMPLETED' } })
  console.log('Order status updated to VIEWING_COMPLETED')

  return { orderId: createdOrder.id, userId: user.id, amount: total, phone: mpesaPhone }
}

async function runNoDbMode(args) {
  if (!args.orderId || !args.userId) {
    console.error('Missing required arguments for --no-db mode: --order-id and --user-id')
    process.exit(1)
  }

  return {
    orderId: args.orderId,
    userId: args.userId,
    amount: Number(args.amount || 100),
    phone: args.phone,
  }
}

async function triggerStkPush(orderId, userId, amount, phone) {
  if (!INTERNAL_SERVICE_SECRET) {
    console.error('Missing INTERNAL_SERVICE_SECRET. Set this env var before running the no-db test.')
    process.exit(1)
  }

  const stkResp = await fetch(`${BASE_URL}/api/stkpush`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-service-secret': INTERNAL_SERVICE_SECRET,
      'x-user-id': userId,
    },
    body: JSON.stringify({ amount, phone, orderId }),
  })

  const stkJson = await stkResp.json().catch(() => null)
  console.log('STK push response:', stkResp.status, stkJson)

  if (!stkResp.ok || !stkJson?.success) {
    const authError = stkJson?.error === 'Unauthorized'
    if (authError) {
      console.error('STK push unauthorized: check INTERNAL_SERVICE_SECRET and x-user-id values.')
    } else {
      console.error('STK push failed; inspect logs and environment variables (MPESA credentials, INTERNAL_SERVICE_SECRET)')
    }
    process.exit(1)
  }

  const checkoutId = stkJson.data?.CheckoutRequestID || stkJson?.CheckoutRequestID
  if (!checkoutId) {
    console.error('Unable to extract CheckoutRequestID from STK push response')
    process.exit(1)
  }

  return checkoutId
}

async function sendMpesaCallback(checkoutId, amount, phone) {
  const callbackPayload = {
    Body: {
      stkCallback: {
        MerchantRequestID: 'test-merchant',
        CheckoutRequestID: checkoutId,
        ResultCode: 0,
        ResultDesc: 'The service request is processed successfully.',
        CallbackMetadata: {
          Item: [
            { Name: 'Amount', Value: amount },
            { Name: 'MpesaReceiptNumber', Value: `TEST${Math.floor(Math.random() * 90000) + 10000}` },
            { Name: 'PhoneNumber', Value: phone }
          ]
        }
      }
    }
  }

  const cbResp = await fetch(`${BASE_URL}/api/mpesa-callback`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(callbackPayload),
  })

  console.log('MPESA callback status:', cbResp.status)
  const cbJson = await cbResp.json().catch(() => null)
  console.log('MPESA callback response:', cbJson)

  return cbJson
}

async function verifyOrder(orderId) {
  const finalOrder = await prisma.order.findUnique({ where: { id: orderId } })
  if (!finalOrder) {
    console.warn('Unable to verify final order state because the DB order was not found.')
    return
  }
  console.log('Final order isPaid:', finalOrder.isPaid, 'status:', finalOrder.status)
}

async function run() {
  const args = parseArgs()
  if (args.help) {
    printHelp()
    return
  }

  let testContext
  if (args.noDb) {
    testContext = await runNoDbMode(args)
  } else {
    testContext = await runDbMode()
  }

  const checkoutId = await triggerStkPush(testContext.orderId, testContext.userId, testContext.amount, testContext.phone)
  console.log('CheckoutRequestID:', checkoutId)
  await new Promise((resolve) => setTimeout(resolve, 1000))
  await sendMpesaCallback(checkoutId, testContext.amount, testContext.phone)

  if (!args.noDb) {
    await verifyOrder(testContext.orderId)
  }

  await prisma.$disconnect()
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
