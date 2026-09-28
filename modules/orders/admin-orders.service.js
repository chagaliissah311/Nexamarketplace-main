import { readAdminOrders, readAdminServiceBookings, writeOrderStatus } from './admin-orders.repository.js'
import { ORDER_STATUS } from './domain/order-status.js'

export const findAdminOrders = (options) => readAdminOrders(options)
export const findAdminServiceBookings = (options) => readAdminServiceBookings(options)
export function updateOrderStatus(orderId, status) {
  if (!orderId || !status) throw new Error('orderId and status are required')
  const normalized = String(status).toUpperCase()
  if (!Object.values(ORDER_STATUS).includes(normalized)) throw new Error(`Invalid status: ${status}`)
  return writeOrderStatus(orderId, normalized)
}
