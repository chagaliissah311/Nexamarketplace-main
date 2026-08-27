import { inngest } from '@/inngest/client';
import logger from '@/lib/logger';

export const JOB_PRIORITY = Object.freeze({ LOW: 1, NORMAL: 5, HIGH: 10, CRITICAL: 20 });

const log = logger.child({ module: 'asyncNotification' });

/**
 * Queue a notification asynchronously
 * Use this instead of createNotification for non-blocking operations
 */
export async function queueNotification({ userId, type, title, body, priority = JOB_PRIORITY.NORMAL }) {
  if (!userId) {
    log.warn({ type }, 'Notification recipient userId is required');
    return null;
  }

  try {
    const result = await inngest.send({
      name: 'notification/send',
      data: { userId, type, title, body, priority },
    });
    const jobId = result?.ids?.[0] || null;
    log.debug({ userId, type, jobId }, 'Notification queued');
    return jobId;
  } catch (err) {
    log.error({ err: err.message, userId, type }, 'Failed to queue notification');
    throw err;
  }
}

/**
 * Queue order placement notification
 */
export async function notifyOrderPlaced(orderId, buyerId, storeId) {
  try {
    await queueNotification({
      userId: buyerId,
      type: 'ORDER_PLACED',
      title: 'Order Placed',
      body: 'Your order has been placed successfully. Please complete the payment.',
      priority: JOB_PRIORITY.HIGH,
    });
  } catch (err) {
    log.error({ err: err.message, orderId }, 'Failed to notify order placement');
  }
}

/**
 * Queue rental booking notifications
 */
export async function notifyRentalBookingCreatedAsync(orderId, buyerId, storeId, productName, bookingDate) {
  try {
    // Notify buyer
    await queueNotification({
      userId: buyerId,
      type: 'BOOKING_REQUESTED',
      title: 'Booking Request Submitted',
      body: `Your viewing request for "${productName}"${bookingDate ? ` on ${bookingDate}` : ''} has been submitted and is awaiting landlord confirmation.`,
      priority: JOB_PRIORITY.NORMAL,
    });
  } catch (err) {
    log.error({ err: err.message, orderId }, 'Failed to notify booking creation');
  }
}

/**
 * Queue booking decision notifications
 */
export async function notifyRentalBookingDecidedAsync(orderId, buyerId, storeId, decidedByUserId, approved, vendorName) {
  try {
    const type = approved ? 'BOOKING_APPROVED' : 'BOOKING_REJECTED';
    const title = approved ? 'Booking Approved' : 'Booking Rejected';
    const message = approved
      ? 'Your landlord has approved your viewing request. Please complete payment via the STK push sent to your phone.'
      : 'Your landlord was unable to accommodate your viewing request at this time.';

    // Notify buyer
    await queueNotification({
      userId: buyerId,
      type,
      title,
      body: message,
      priority: JOB_PRIORITY.HIGH,
    });

    // Notify vendor
    if (storeId) {
      await queueNotification({
        userId: decidedByUserId,
        type,
        title: `Booking ${approved ? 'Approved' : 'Rejected'}`,
        body: `You ${approved ? 'approved' : 'rejected'} a viewing request.`,
        priority: JOB_PRIORITY.NORMAL,
      });
    }
  } catch (err) {
    log.error({ err: err.message, orderId }, 'Failed to notify booking decision');
  }
}

/**
 * Queue order completion notification
 */
export async function notifyOrderCompleted(orderId, buyerId) {
  try {
    await queueNotification({
      userId: buyerId,
      type: 'ORDER_COMPLETED',
      title: 'Order Completed',
      body: 'Your order has been completed. Thank you for your purchase!',
      priority: JOB_PRIORITY.NORMAL,
    });
  } catch (err) {
    log.error({ err: err.message, orderId }, 'Failed to notify order completion');
  }
}

/**
 * Queue review received notification
 */
export async function notifyReviewReceived(storeUserId, reviewerName, productName) {
  try {
    await queueNotification({
      userId: storeUserId,
      type: 'REVIEW_RECEIVED',
      title: 'New Review',
      body: `${reviewerName} left a review for "${productName}".`,
      priority: JOB_PRIORITY.NORMAL,
    });
  } catch (err) {
    log.error({ err: err.message, storeUserId }, 'Failed to notify review received');
  }
}

export default {
  queueNotification,
  notifyOrderPlaced,
  notifyRentalBookingCreatedAsync,
  notifyRentalBookingDecidedAsync,
  notifyOrderCompleted,
  notifyReviewReceived,
};
