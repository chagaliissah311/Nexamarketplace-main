import redis from './redisClient';
import logger from './logger';
import crypto from 'crypto';

const log = logger.child({ module: 'mpesaIdempotency' });

const IDEMPOTENCY_TTL = 24 * 60 * 60; // 24 hours

/**
 * Generate idempotency key from M-Pesa callback data
 */
export function generateIdempotencyKey(data) {
  const { CheckoutRequestID, TransactionDesc, Amount, MpesaReceiptNumber } = data;
  
  // Combine multiple fields to create unique key
  const combined = `${CheckoutRequestID || ''}:${MpesaReceiptNumber || ''}:${Amount || ''}`;
  const hash = crypto.createHash('sha256').update(combined).digest('hex');
  
  return `mpesa:idempotent:${hash}`;
}

/**
 * Check if callback has already been processed
 */
export async function isCallbackProcessed(idempotencyKey) {
  if (!redis) return false;
  
  try {
    const processed = await redis.get(idempotencyKey);
    if (processed) {
      log.warn({ idempotencyKey }, 'Duplicate callback detected');
      return true;
    }
    return false;
  } catch (err) {
    log.warn({ err: err.message }, 'Failed to check idempotency');
    return false;
  }
}

/**
 * Mark callback as processed
 */
export async function markCallbackProcessed(idempotencyKey, data = {}) {
  if (!redis) return;
  
  try {
    const value = JSON.stringify({
      processedAt: new Date().toISOString(),
      ...data,
    });
    
    await redis.setex(idempotencyKey, IDEMPOTENCY_TTL, value);
    log.info({ idempotencyKey }, 'Callback marked as processed');
  } catch (err) {
    log.warn({ err: err.message }, 'Failed to mark callback as processed');
  }
}

/**
 * Get previous callback result if available
 */
export async function getPreviousCallbackResult(idempotencyKey) {
  if (!redis) return null;
  
  try {
    const result = await redis.get(idempotencyKey);
    if (result) {
      return JSON.parse(result);
    }
    return null;
  } catch (err) {
    log.warn({ err: err.message }, 'Failed to retrieve previous callback result');
    return null;
  }
}

/**
 * Validate M-Pesa callback signature for authenticity
 */
export function validateMpesaSignature(requestBody, signature, secret) {
  try {
    const bodyString = typeof requestBody === 'string' ? requestBody : JSON.stringify(requestBody);
    const expectedSignature = crypto
      .createHmac('sha256', secret)
      .update(bodyString)
      .digest('hex');
    
    const signatureBuffer = Buffer.from((signature || '').trim().toLowerCase(), 'utf8');
    const expectedBuffer = Buffer.from(expectedSignature.toLowerCase(), 'utf8');
    
    if (signatureBuffer.length !== expectedBuffer.length) return false;
    
    return crypto.timingSafeEqual(signatureBuffer, expectedBuffer);
  } catch (err) {
    log.error({ err: err.message }, 'Signature validation error');
    return false;
  }
}

/**
 * Validate M-Pesa callback data integrity
 */
export function validateCallbackData(data) {
  const errors = [];
  const callbackItems = data?.CallbackMetadata?.Item || [];
  const callbackAmount = data?.Amount ?? callbackItems.find((item) => item?.Name === 'Amount')?.Value;
  
  if (!data.CheckoutRequestID) errors.push('Missing CheckoutRequestID');
  if (data.ResultCode === 0 && !callbackAmount) errors.push('Missing Amount');
  if (data.ResultCode === undefined) errors.push('Missing ResultCode');
  
  // Validate amount is positive
  if (callbackAmount && Number(callbackAmount) <= 0) {
    errors.push('Invalid amount: must be positive');
  }
  
  // Validate result code is numeric
  if (data.ResultCode !== undefined && isNaN(parseInt(data.ResultCode))) {
    errors.push('Invalid ResultCode: must be numeric');
  }
  
  return { valid: errors.length === 0, errors };
}

export default {
  generateIdempotencyKey,
  isCallbackProcessed,
  markCallbackProcessed,
  getPreviousCallbackResult,
  validateMpesaSignature,
  validateCallbackData,
};
