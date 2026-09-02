import { beforeEach, describe, expect, it, vi } from 'vitest'

const paymentRepository = vi.hoisted(() => ({ findPesapalCheckoutOrders: vi.fn(), findPesapalCheckoutUser: vi.fn(), savePesapalCheckout: vi.fn() }))
const pesapal = vi.hoisted(() => ({
  getPesapalConfig: vi.fn(),
  submitPesapalOrder: vi.fn(),
  normalizePesapalBillingAddress: vi.fn((payload = {}) => {
    const { email = '', phone = '' } = payload
    const normalizedEmail = typeof email === 'string' ? email.trim() : ''
    const normalizedPhone = typeof phone === 'string' ? phone.trim() : ''
    const billingAddress = {}
    if (normalizedEmail) billingAddress.email_address = normalizedEmail
    if (normalizedPhone) billingAddress.phone_number = normalizedPhone
    if (!Object.keys(billingAddress).length) throw new Error('Provide an email or phone number to continue with Pesapal checkout')
    return billingAddress
  }),
}))
vi.mock('@/modules/payments/payments.repository.js', () => paymentRepository)
vi.mock('@/lib/pesapal', () => pesapal)

const orderRepository = vi.hoisted(() => ({ readAdminOrders: vi.fn(), writeOrderStatus: vi.fn() }))
vi.mock('@/modules/orders/admin-orders.repository.js', () => orderRepository)

const storeRepository = vi.hoisted(() => ({
  findStoreForOwner: vi.fn(),
  findStoreByUsername: vi.fn(),
  createStoreApplication: vi.fn(),
}))
vi.mock('@/modules/stores/stores.repository.js', () => storeRepository)

import { createPesapalCheckout } from '@/modules/payments/index.js'
import { updateOrderStatus } from '@/modules/orders/index.js'
import { getStoreRegistrationStatus, submitStoreApplication } from '@/modules/stores/index.js'

describe('critical payment contract', () => {
  beforeEach(() => vi.clearAllMocks())

  it('rejects checkout when any requested order is not owned and payable', async () => {
    paymentRepository.findPesapalCheckoutOrders.mockResolvedValue([{ id: 'order-1', total: 100 }])
    await expect(createPesapalCheckout({ userId: 'buyer-1', orderIds: ['order-1', 'order-2'], origin: 'https://example.test' })).rejects.toThrow('not available')
    expect(pesapal.submitPesapalOrder).not.toHaveBeenCalled()
  })

  it('persists provider tracking only after a valid provider response', async () => {
    paymentRepository.findPesapalCheckoutOrders.mockResolvedValue([{ id: 'order-1', total: 250 }])
    paymentRepository.findPesapalCheckoutUser.mockResolvedValue({ email: 'buyer@example.test' })
    pesapal.getPesapalConfig.mockReturnValue({ ipnId: 'ipn-1' })
    pesapal.submitPesapalOrder.mockResolvedValue({ order_tracking_id: 'track-1', redirect_url: 'https://pay.example.test/1' })
    const result = await createPesapalCheckout({ userId: 'buyer-1', orderIds: ['order-1'], paymentPhone: '254700000000', origin: 'https://example.test' })
    expect(result).toEqual({ redirectUrl: 'https://pay.example.test/1', trackingId: 'track-1' })
    expect(paymentRepository.savePesapalCheckout).toHaveBeenCalledOnce()
  })

  it('rejects checkout when no usable billing contact is available', async () => {
    paymentRepository.findPesapalCheckoutOrders.mockResolvedValue([{ id: 'order-1', total: 250 }])
    paymentRepository.findPesapalCheckoutUser.mockResolvedValue({ email: '' })
    await expect(createPesapalCheckout({ userId: 'buyer-1', orderIds: ['order-1'], paymentPhone: '', origin: 'https://example.test' })).rejects.toThrow('Provide an email or phone number')
    expect(pesapal.submitPesapalOrder).not.toHaveBeenCalled()
  })
})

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
