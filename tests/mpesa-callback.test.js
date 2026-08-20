import { describe, expect, it } from 'vitest';
import { selectCallbackOrderCandidates } from '../lib/mpesaCallbackMatching.js';
import { validateCallbackData } from '../lib/mpesaIdempotency.js';

describe('selectCallbackOrderCandidates', () => {
  it('matches recent unpaid MPESA orders by amount when checkoutRequestId lookup misses', () => {
    const now = new Date('2026-07-02T12:00:00.000Z');
    const orders = [
      {
        id: 'order-1',
        total: 100,
        createdAt: new Date('2026-07-02T11:50:00.000Z'),
        paymentMethod: 'MPESA',
        isPaid: false,
        status: 'ORDER_PLACED',
      },
      {
        id: 'order-2',
        total: 200,
        createdAt: new Date('2026-07-02T11:50:00.000Z'),
        paymentMethod: 'MPESA',
        isPaid: false,
        status: 'ORDER_PLACED',
      },
      {
        id: 'order-3',
        total: 100,
        createdAt: new Date('2026-07-02T11:20:00.000Z'),
        paymentMethod: 'MPESA',
        isPaid: false,
        status: 'ORDER_PLACED',
      },
    ];

    const result = selectCallbackOrderCandidates(orders, "", 100, now);

    expect(result.map((order) => order.id)).toEqual(['order-1']);
  });

  it('matches unpaid MPESA orders that are slightly older but still within the payment reconciliation window', () => {
    const now = new Date('2026-07-02T12:00:00.000Z');
    const orders = [
      {
        id: 'order-stale',
        total: 150,
        createdAt: new Date('2026-07-02T10:00:00.000Z'),
        paymentMethod: 'MPESA',
        isPaid: false,
        status: 'ORDER_PLACED',
      },
      {
        id: 'order-other',
        total: 400,
        createdAt: new Date('2026-07-02T11:45:00.000Z'),
        paymentMethod: 'MPESA',
        isPaid: false,
        status: 'ORDER_PLACED',
      },
    ];

    const result = selectCallbackOrderCandidates(orders, "", 150, now);

    expect(result.map((order) => order.id)).toEqual(['order-stale']);
  });
});

describe('validateCallbackData', () => {
  it('accepts the amount in Safaricom callback metadata', () => {
    const result = validateCallbackData({
      CheckoutRequestID: 'ws_CO_123',
      ResultCode: 0,
      CallbackMetadata: {
        Item: [{ Name: 'Amount', Value: 100 }],
      },
    });

    expect(result.valid).toBe(true);
  });
});
