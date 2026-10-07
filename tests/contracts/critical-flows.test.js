import { beforeEach, describe, expect, it, vi } from 'vitest'

const orderRepository = vi.hoisted(() => ({ readAdminOrders: vi.fn(), writeOrderStatus: vi.fn() }))
vi.mock('@/modules/orders/admin-orders.repository.js', () => orderRepository)

const storeRepository = vi.hoisted(() => ({
  findStoreForOwner: vi.fn(),
  findStoreByUsername: vi.fn(),
  createStoreApplication: vi.fn(),
}))
vi.mock('@/modules/stores/stores.repository.js', () => storeRepository)

import { updateOrderStatus } from '@/modules/orders/index.js'
import { getStoreRegistrationStatus, submitStoreApplication } from '@/modules/stores/index.js'

describe('critical authorization and order transition contract', () => {
  it('rejects unknown order states before writing', async () => {
    await expect(() => updateOrderStatus('order-1', 'HACKED')).toThrow('Invalid status')
    expect(orderRepository.writeOrderStatus).not.toHaveBeenCalled()
  })

  it('normalizes allowed states before persistence', async () => {
    orderRepository.writeOrderStatus.mockResolvedValue({ id: 'order-1', status: 'COMPLETED' })
    await updateOrderStatus('order-1', 'completed')
    expect(orderRepository.writeOrderStatus).toHaveBeenCalledWith('order-1', 'COMPLETED')
  })
})

describe('critical vendor onboarding contract', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns the existing application instead of creating a duplicate store', async () => {
    storeRepository.findStoreForOwner.mockResolvedValue({ id: 'store-1', status: 'pending' })
    await expect(submitStoreApplication('vendor-1', { username: 'nexa-shop' })).resolves.toEqual({
      existing: true,
      store: { id: 'store-1', status: 'pending' },
    })
    expect(storeRepository.createStoreApplication).not.toHaveBeenCalled()
  })

  it('checks registration without creating or promoting a vendor account', async () => {
    storeRepository.findStoreForOwner.mockResolvedValue(null)

    await expect(getStoreRegistrationStatus('buyer-1')).resolves.toBe('not registered')
    expect(storeRepository.createStoreApplication).not.toHaveBeenCalled()
  })

  it('rejects a username already owned by another store', async () => {
    storeRepository.findStoreForOwner.mockResolvedValue(null)
    storeRepository.findStoreByUsername.mockResolvedValue({ id: 'store-2' })
    await expect(submitStoreApplication('vendor-1', { username: 'taken' })).rejects.toThrow('USERNAME_TAKEN')
    expect(storeRepository.createStoreApplication).not.toHaveBeenCalled()
  })
})
