import { beforeEach, describe, expect, it, vi } from 'vitest'

const paymentRepository = vi.hoisted(() => ({ findPesapalCheckoutOrders: vi.fn(), findPesapalCheckoutUser: vi.fn(), savePesapalCheckout: vi.fn() }))
const pesapal = vi.hoisted(() => ({ getPesapalConfig: vi.fn(), submitPesapalOrder: vi.fn() }))
vi.mock('@/modules/payments/payments.repository.js', () => paymentRepository)
vi.mock('@/lib/pesapal', () => pesapal)

const orderRepository = vi.hoisted(() => ({ readAdminOrders: vi.fn(), writeOrderStatus: vi.fn() }))
vi.mock('@/modules/orders/admin-orders.repository.js', () => orderRepository)

import { createPesapalCheckout } from '@/modules/payments/index.js'
import { updateOrderStatus } from '@/modules/orders/index.js'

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
