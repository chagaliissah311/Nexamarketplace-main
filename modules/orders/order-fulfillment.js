import { inngest } from '@/inngest/client';

export async function queueOrderFulfillment(orderIds) {
  const uniqueOrderIds = [...new Set((Array.isArray(orderIds) ? orderIds : [orderIds]).filter(Boolean))];

  if (!uniqueOrderIds.length) {
    return { queued: false, orderIds: [] };
  }

  const result = await inngest.send({
    name: 'order/payment.confirmed',
    data: { orderIds: uniqueOrderIds },
  });

  return {
    queued: true,
    orderIds: uniqueOrderIds,
    ids: result?.ids || [],
  };
}

export default { queueOrderFulfillment };
