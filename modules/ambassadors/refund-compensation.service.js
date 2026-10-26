export async function compensateFailedRefund(tx, { refund, order, actorId, reason }) {
  const commission = await tx.commission.findUnique({
    where: { orderId: order.id },
    include: { adjustments: true, event: { select: { startsAt: true, endsAt: true, status: true } } },
  });
  if (commission) {
    const failedRefundAdjustment = commission.adjustments.find((item) => item.refundId === refund.id);
    if (failedRefundAdjustment) {
      await tx.commissionAdjustment.create({
        data: {
          commissionId: commission.id,
          type: "RESTORATION",
          ticketCountDelta: -failedRefundAdjustment.ticketCountDelta,
          grossAmountDelta: -BigInt(failedRefundAdjustment.grossAmountDelta),
          commissionAmountDelta: -BigInt(failedRefundAdjustment.commissionAmountDelta),
          reason: `Refund ${refund.id} failed: ${reason}`,
          actorId,
        },
      });
      if (commission.status === "REVERSED" && commission.event.status !== "CANCELLED") {
        const holdUntil = commission.event.endsAt || commission.event.startsAt;
        const netCommission = BigInt(commission.commissionAmount) +
          commission.adjustments.reduce((sum, adjustment) => sum + BigInt(adjustment.commissionAmountDelta), 0n) -
          BigInt(failedRefundAdjustment.commissionAmountDelta);
        if (netCommission > 0n) {
          await tx.commission.update({
            where: { id: commission.id },
            data: { status: holdUntil && new Date(holdUntil) <= new Date() ? "APPROVED" : "PENDING" },
          });
        }
      }
      await tx.ambassadorAuditLog.create({
        data: {
          ambassadorId: commission.ambassadorId,
          eventId: commission.eventId,
          commissionId: commission.id,
          actorId,
          action: "COMMISSION_REFUND_RESTORED",
          details: {
            refundId: refund.id,
            reason,
            commissionAmountDelta: (-BigInt(failedRefundAdjustment.commissionAmountDelta)).toString(),
          },
        },
      });
    }
  }

  const seller = await tx.order.findUnique({
    where: { id: order.id },
    select: { store: { select: { userId: true } } },
  });
  if (!seller?.store?.userId) return;

  const debit = await tx.sellerLedgerEntry.findFirst({
    where: {
      userId: seller.store.userId,
      entryType: "REFUND",
      referenceType: "REFUND",
      referenceId: refund.id,
    },
    select: { id: true },
  });
  if (!debit) return;

  await tx.sellerLedgerEntry.createMany({
    data: [{
      userId: seller.store.userId,
      entryType: "REFUND",
      amount: `-${refund.amount.toString()}`,
      referenceType: "REFUND_FAILURE",
      referenceId: refund.id,
      metadata: { orderId: order.id, reason },
    }],
    skipDuplicates: true,
  });
}
