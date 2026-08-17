import jobQueue, { JOB_PRIORITY } from '@/lib/jobQueue';
import prisma from '@/lib/prisma';
import cache from '@/lib/cache';
import logger from '@/lib/logger';

const log = logger.child({ module: 'jobWorker' });

// ============================================================================
// JOB HANDLERS REGISTRATION
// ============================================================================

/**
 * Send notification job handler
 */
jobQueue.register('send-notification', async (data) => {
  const { userId, type, title, body } = data;
  
  if (!userId || !type || !title) {
    throw new Error('Missing required notification fields');
  }

  return prisma.notification.create({
    data: {
      userId,
      type,
      title,
      body,
    },
  });
}, { maxRetries: 2, timeout: 5000 });

/**
 * Send email job handler
 */
jobQueue.register('send-email', async (data) => {
  const { to, subject, template, variables } = data;
  
  if (!to || !subject) {
    throw new Error('Missing required email fields');
  }

  // Placeholder for email service integration
  log.info({ to, subject }, 'Email queued (placeholder)');
  
  // In production, integrate with SendGrid, Mailgun, or similar
  // const emailService = require('@/lib/emailService');
  // return emailService.send({ to, subject, template, variables });
  
  return { sent: true, to, subject };
}, { maxRetries: 3, timeout: 10000 });

/**
 * Process refund job handler
 */
jobQueue.register('process-refund', async (data) => {
  const { orderId, amount, reason } = data;
  
  if (!orderId || !amount) {
    throw new Error('Missing required refund fields');
  }

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { user: true, store: true },
  });

  if (!order) {
    throw new Error('Order not found');
  }

  // Create refund record
  const refund = await prisma.refund.create({
    data: {
      orderId,
      amount,
      reason: reason || 'Customer request',
      status: 'PROCESSED',
    },
  });

  // Notify user
  await jobQueue.addJob('send-notification', {
    userId: order.userId,
    type: 'ORDER_COMPLETED',
    title: 'Refund Processed',
    body: `Your refund of KES ${amount} has been processed and will appear in your account within 2-3 business days.`,
  }, { priority: JOB_PRIORITY.HIGH });

  return refund;
}, { maxRetries: 1, timeout: 15000 });

/**
 * Record order event job handler
 */
jobQueue.register('record-order-event', async (data) => {
  const { orderId, eventType, details } = data;
  
  if (!orderId || !eventType) {
    throw new Error('Missing required order event fields');
  }

  return prisma.orderEvent.create({
    data: {
      orderId,
      eventType,
      details: details || {},
    },
  });
}, { maxRetries: 2, timeout: 5000 });

/**
 * Process payout job handler
 */
jobQueue.register('process-payout', async (data) => {
  const { storeId, amount, reference } = data;
  
  if (!storeId || !amount) {
    throw new Error('Missing required payout fields');
  }

  const store = await prisma.store.findUnique({
    where: { id: storeId },
    include: { user: true },
  });

  if (!store) {
    throw new Error('Store not found');
  }

  // Record payout
  const payout = await prisma.contributorPayout.create({
    data: {
      userId: store.userId,
      amount,
      fee: 0,
      netAmount: amount,
      status: 'INITIATED',
      reference: reference || `payout-${Date.now()}`,
    },
  });

  // Invalidate store cache
  await cache.invalidateStoreCache(storeId);

  // Notify vendor
  await jobQueue.addJob('send-notification', {
    userId: store.userId,
    type: 'PAYOUT_SENT',
    title: 'Payout Processed',
    body: `Your payout of KES ${amount} has been initiated and will appear in your account shortly.`,
  }, { priority: JOB_PRIORITY.NORMAL });

  return payout;
}, { maxRetries: 2, timeout: 15000 });

/**
 * Invalidate cache job handler
 */
jobQueue.register('invalidate-cache', async (data) => {
  const { tag } = data;
  
  if (!tag) {
    throw new Error('Missing cache tag');
  }

  await cache.invalidateCacheTag(tag);
  log.info({ tag }, 'Cache invalidated');
  
  return { invalidated: tag };
}, { maxRetries: 1, timeout: 5000 });

/**
 * Cleanup expired orders job handler
 */
jobQueue.register('cleanup-expired-orders', async (data) => {
  const expiredOrders = await prisma.order.findMany({
    where: {
      isPaid: false,
      paymentExpiresAt: {
        lt: new Date(),
      },
      status: { not: 'EXPIRED' },
    },
    select: { id: true },
  });

  if (expiredOrders.length === 0) {
    return { cleaned: 0 };
  }

  const result = await prisma.order.updateMany({
    where: {
      id: { in: expiredOrders.map((o) => o.id) },
    },
    data: { status: 'EXPIRED' },
  });

  log.info({ cleaned: result.count }, 'Expired orders cleaned up');
  
  return { cleaned: result.count };
}, { maxRetries: 2, timeout: 30000 });

// ============================================================================
// WORKER ORCHESTRATION
// ============================================================================

/**
 * Start job worker process (run in a separate Node.js process/worker thread)
 */
export async function startJobWorker() {
  log.info('Starting job worker');

  // Process different job types with concurrency
  const jobTypes = [
    'send-notification',
    'send-email',
    'record-order-event',
    'invalidate-cache',
    'process-refund',
    'process-payout',
  ];

  const interval = setInterval(async () => {
    try {
      for (const jobType of jobTypes) {
        // Process 1-3 jobs per type per cycle
        await jobQueue.processJobs(jobType, 3);
      }
    } catch (err) {
      log.error({ err: err.message }, 'Job worker error');
    }
  }, 5000); // Check every 5 seconds

  log.info('Job worker started');
  
  return () => {
    clearInterval(interval);
    log.info('Job worker stopped');
  };
}

/**
 * Run a cleanup job periodically
 */
export async function scheduleCleanupJob() {
  // Run cleanup every 6 hours
  const interval = setInterval(async () => {
    try {
      await jobQueue.addJob('cleanup-expired-orders', {}, { priority: 10 });
      log.info('Cleanup job scheduled');
    } catch (err) {
      log.error({ err: err.message }, 'Failed to schedule cleanup job');
    }
  }, 6 * 60 * 60 * 1000);

  return () => clearInterval(interval);
}

export default { startJobWorker, scheduleCleanupJob };
