import 'dotenv/config';
import prisma from '../lib/prisma.js';
import logger from '../lib/logger.js';

const log = logger.child({ module: 'reconcile-mpesa-orders' });

function timestampInEAT(date = new Date()) {
  const eat = new Date(date.getTime() + 3 * 60 * 60 * 1000);
  return `${eat.getUTCFullYear()}${String(eat.getUTCMonth() + 1).padStart(2, '0')}${String(eat.getUTCDate()).padStart(2, '0')}${String(eat.getUTCHours()).padStart(2, '0')}${String(eat.getUTCMinutes()).padStart(2, '0')}${String(eat.getUTCSeconds()).padStart(2, '0')}`;
}

async function verifyStkPayment(checkoutRequestId) {
  if (!checkoutRequestId || typeof checkoutRequestId !== 'string') {
    return { verified: false, reason: 'Missing checkout request ID' };
  }

  const shortcode = process.env.MPESA_SHORTCODE?.trim();
  const passkey = process.env.MPESA_PASSKEY?.trim();
  const consumerKey = process.env.MPESA_CONSUMER_KEY?.trim();
  const consumerSecret = process.env.MPESA_CONSUMER_SECRET?.trim();

  if (!shortcode || !passkey || !consumerKey || !consumerSecret) {
    throw new Error('M-Pesa STK query credentials are not configured');
  }

  const baseUrl = process.env.MPESA_ENVIRONMENT === 'production'
    ? 'https://api.safaricom.co.ke'
    : 'https://sandbox.safaricom.co.ke';

  const tokenResponse = await fetch(`${baseUrl}/oauth/v1/generate?grant_type=client_credentials`, {
    method: 'GET',
    headers: { Authorization: `Basic ${Buffer.from(`${consumerKey}:${consumerSecret}`).toString('base64')}` },
  });

  const tokenData = await tokenResponse.json();
  if (!tokenResponse.ok || !tokenData.access_token) {
    throw new Error(`M-Pesa token request failed: ${JSON.stringify(tokenData)}`);
  }

  const timestamp = timestampInEAT();
  const queryResponse = await fetch(`${baseUrl}/mpesa/stkpushquery/v1/query`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${tokenData.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      BusinessShortCode: shortcode,
      Password: Buffer.from(`${shortcode}${passkey}${timestamp}`).toString('base64'),
      Timestamp: timestamp,
      CheckoutRequestID: checkoutRequestId,
    }),
  });

  const result = await queryResponse.json().catch(() => ({}));
  const verified = String(result.CheckoutRequestID || '') === checkoutRequestId && String(result.ResultCode) === '0';
  if (!verified) {
    console.log(`VERIFY DEBUG: checkoutRequestId=${checkoutRequestId}, response=${JSON.stringify(result)}`);
  }
  return { verified, result };
}

async function reconcile() {
  const orders = await prisma.order.findMany({
    where: {
      paymentMethod: 'MPESA',
      isPaid: false,
      checkoutRequestId: { not: null },
      status: { notIn: ['CANCELLED', 'REFUNDED', 'REQUIRES_REVIEW'] },
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
    select: {
      id: true,
      status: true,
      total: true,
      checkoutRequestId: true,
      paymentExpiresAt: true,
      createdAt: true,
    },
  });

  console.log(`Found ${orders.length} unpaid MPESA orders to reconcile`);
  console.log(`Environment: ${process.env.MPESA_ENVIRONMENT || 'sandbox (default)'}`);

  for (const order of orders) {
    if (!order.checkoutRequestId) continue;

    try {
      const result = await verifyStkPayment(order.checkoutRequestId);
      if (!result.verified) {
        console.log(`SKIP ${order.id}: checkoutRequestId=${order.checkoutRequestId} not verified`);
        console.log(`  API response:`, JSON.stringify(result.result || {}));
        continue;
      }

      const updated = await prisma.order.update({
        where: { id: order.id },
        data: {
          isPaid: true,
          status: order.status === 'BOOKING_REQUESTED' ? 'VIEWING_SCHEDULED' : 'CONFIRMED',
          paymentExpiresAt: null,
          mpesaCallbackProcessedAt: new Date(),
        },
      });

      log.info({ orderId: updated.id, checkoutRequestId: updated.checkoutRequestId, status: updated.status, total: updated.total }, 'Reconciled paid MPESA order');
      console.log(`PAID ${updated.id}: ${updated.checkoutRequestId} -> ${updated.status} | total=${updated.total}`);
    } catch (error) {
      log.error({ orderId: order.id, err: error }, 'Failed to reconcile order');
      console.error(`ERROR ${order.id}: ${error.message}`);
    }
  }
}

reconcile().catch((error) => {
  console.error('Reconciliation failed:', error);
  process.exit(1);
});
