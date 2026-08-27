import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/prisma.js', () => ({
  default: {
    dispute: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    order: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    disputeTimeline: {
      create: vi.fn(),
    },
    $transaction: vi.fn(),
  },
}));

const { findDisputes, createDispute, transitionDispute } = await import('../../services/dispute.service.js');

const mockDispute = (overrides = {}) => ({
  id: 'dispute_1',
  orderId: 'order_1',
  openedBy: 'user_1',
  status: 'OPEN',
  resolution: null,
  resolvedAt: null,
  createdAt: new Date('2026-01-01'),
  updatedAt: new Date('2026-01-01'),
  order: {
    id: 'order_1',
    userId: 'user_1',
    total: '1000',
    status: 'DISPUTED',
    store: { userId: 'store_user_1', name: 'Store A' },
  },
  ...overrides,
});

describe('findDisputes', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('queries Prisma with an OR where clause', async () => {
    const { default: prisma } = await import('../../lib/prisma.js');
    prisma.dispute.findMany.mockResolvedValue([mockDispute()]);

    const result = await findDisputes('user_1', 'user_1', 'store_user_1');

    expect(prisma.dispute.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [
            { openedBy: 'user_1' },
            { order: { userId: 'user_1' } },
            { order: { store: { userId: 'store_user_1' } } },
          ],
        },
      })
    );
    expect(result).toHaveLength(1);
  });
});

describe('createDispute', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('creates a dispute and marks the order as DISPUTED', async () => {
    const { default: prisma } = await import('../../lib/prisma.js');
    prisma.order.findUnique.mockResolvedValue({
      id: 'order_1',
      userId: 'user_1',
      status: 'ORDER_PLACED',
      dispute: null,
      store: { userId: 'store_user_1' },
    });
    prisma.$transaction.mockImplementation(async (fn) => fn(prisma));
    prisma.dispute.create.mockResolvedValue(mockDispute({ status: 'OPEN' }));

    const result = await createDispute('order_1', 'user_1', 'Item not as described');

    expect(result.status).toBe('OPEN');
    expect(prisma.order.update).toHaveBeenCalledWith({
      where: { id: 'order_1' },
      data: { status: 'DISPUTED' },
    });
  });

  it('rejects closed orders', async () => {
    const { default: prisma } = await import('../../lib/prisma.js');
    prisma.order.findUnique.mockResolvedValue({
      id: 'order_1',
      userId: 'user_1',
      status: 'REFUNDED',
      dispute: null,
      store: { userId: 'store_user_1' },
    });

    await expect(createDispute('order_1', 'user_1', 'Bad item')).rejects.toThrow('Cannot dispute a closed order');
  });
});

describe('transitionDispute', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('allows admin to resolve a dispute in buyer\'s favor', async () => {
    const { default: prisma } = await import('../../lib/prisma.js');
    prisma.$transaction.mockImplementation(async (fn) => fn(prisma));
    prisma.dispute.update.mockResolvedValue(mockDispute({ status: 'RESOLVED_BUYER' }));

    const result = await transitionDispute('dispute_1', 'RESOLVED_BUYER', 'Refund issued', mockDispute(), 'order_1', 'admin');

    expect(result.status).toBe('RESOLVED_BUYER');
    expect(prisma.order.update).toHaveBeenCalledWith({
      where: { id: 'order_1' },
      data: { status: 'REFUNDED' },
    });
  });

  it('blocks non-admin from resolving a dispute', async () => {
    const { default: prisma } = await import('../../lib/prisma.js');

    await expect(transitionDispute('dispute_1', 'RESOLVED_BUYER', 'Refund issued', mockDispute(), 'order_1', 'buyer')).rejects.toThrow(
      'Only an admin can resolve or cancel this dispute'
    );
  });

  it('blocks non-vendor from responding to a dispute', async () => {
    const { default: prisma } = await import('../../lib/prisma.js');

    await expect(transitionDispute('dispute_1', 'VENDOR_RESPONSE', 'We disagree', mockDispute(), 'order_1', 'buyer')).rejects.toThrow(
      'Only the vendor can respond to this dispute'
    );
  });

  it('allows vendor to respond', async () => {
    const { default: prisma } = await import('../../lib/prisma.js');
    prisma.$transaction.mockImplementation(async (fn) => fn(prisma));
    prisma.dispute.update.mockResolvedValue(mockDispute({ status: 'VENDOR_RESPONSE' }));

    const result = await transitionDispute('dispute_1', 'VENDOR_RESPONSE', 'We disagree', mockDispute(), 'order_1', 'vendor');

    expect(result.status).toBe('VENDOR_RESPONSE');
  });
});
