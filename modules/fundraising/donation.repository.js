import prisma from "@/lib/prisma";

// A single aggregate reads a consistent snapshot of settled donations. Avoid a
// separate read/modify/write counter that can lose concurrent contributions.
export async function getCampaignDonationTotal(campaignId) {
  const result = await prisma.donation.aggregate({
    where: { campaignId, status: "confirmed" },
    _sum: { amountCents: true },
  });
  return result._sum.amountCents ?? 0n;
}

export function findDonationByIdempotencyKey(idempotencyKey) {
  return prisma.donation.findUnique({ where: { idempotencyKey } });
}

export async function createDonationOrGetExisting(data) {
  try {
    return await prisma.$transaction(async (tx) => {
      // Serialize per donor across both providers and recurring jobs. API limits
      // alone can be bypassed by alternating endpoints or concurrent requests.
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${data.donorId} FOR UPDATE`;
      const existing = await tx.donation.findUnique({ where: { idempotencyKey: data.idempotencyKey } });
      if (existing) return existing;
      const recent = await tx.donation.count({ where: { donorId: data.donorId, createdAt: { gte: new Date(Date.now() - 10 * 60_000) } } });
      if (recent >= 10) throw new Error("DONATION_VELOCITY_LIMIT");
      return tx.donation.create({ data });
    });
  } catch (error) {
    if (error?.code !== "P2002") throw error;
    const existing = await findDonationByIdempotencyKey(data.idempotencyKey);
    if (!existing) throw error;
    return existing;
  }
}

export function findCampaignStatus(id) {
  return prisma.campaign.findUnique({ where: { id }, select: { id: true, status: true } });
}

export function findDonationStatus(id) {
  return prisma.donation.findUnique({ where: { id }, select: { id: true, status: true } });
}

export function findDonationStatusForDonor(id, donorId) {
  return prisma.donation.findFirst({
    where: { id, donorId },
    select: {
      id: true,
      status: true,
      paymentProvider: true,
      amountCents: true,
      chargeAmountCents: true,
      confirmedAt: true,
      campaign: { select: { slug: true, title: true } },
    },
  });
}

export function findActiveFundraisingCampaignBySlug(slug) {
  return prisma.campaign.findFirst({
    where: { slug, status: "active", OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
    select: { id: true, goalAmountCents: true },
  });
}

export async function getFundraisingCampaignDonationStats(campaignId) {
  const result = await prisma.donation.aggregate({
    where: { campaignId, status: "confirmed" },
    _sum: { amountCents: true },
    _count: { _all: true },
  });
  return {
    raisedAmountCents: (result._sum.amountCents ?? 0n).toString(),
    donorCount: result._count._all,
  };
}

export async function listRecentFundraisingDonations(campaignId, take = 8) {
  return prisma.donation.findMany({
    where: { campaignId, status: "confirmed" },
    orderBy: { confirmedAt: "desc" },
    take,
    select: {
      id: true,
      amountCents: true,
      isAnonymous: true,
      showInLeaderboard: true,
      donorName: true,
      confirmedAt: true,
      donor: { select: { name: true } },
    },
  });
}

export async function listFundraisingLeaderboard(campaignId, take = 10) {
  const totals = await prisma.donation.groupBy({
    by: ["donorId"],
    where: { campaignId, status: "confirmed", isAnonymous: false, showInLeaderboard: true, donorId: { not: null } },
    _sum: { amountCents: true },
    _count: { _all: true },
    orderBy: { _sum: { amountCents: "desc" } },
    take,
  });
  const donorIds = totals.map(({ donorId }) => donorId).filter(Boolean);
  const donors = donorIds.length
    ? await prisma.user.findMany({ where: { id: { in: donorIds } }, select: { id: true, name: true } })
    : [];
  const names = new Map(donors.map(({ id, name }) => [id, name]));
  return totals.map((row) => ({
    donorId: row.donorId,
    name: names.get(row.donorId) || "Supporter",
    amountCents: (row._sum.amountCents ?? 0n).toString(),
    donationCount: row._count._all,
  }));
}

export function findDonationByProviderReference(paymentProvider, providerReference) {
  return prisma.donation.findUnique({
    where: { paymentProvider_providerReference: { paymentProvider, providerReference } },
  });
}

export function findPesapalDonationForCallback(trackingId, merchantReference) {
  const references = [];
  if (trackingId) references.push({ providerReference: trackingId });
  if (merchantReference) references.push({ providerMerchantReference: merchantReference });
  if (!references.length) return Promise.resolve(null);
  return prisma.donation.findFirst({ where: { paymentProvider: "pesapal", OR: references } });
}

export function findPayHeroDonationForCallback(references) {
  const values = [...new Set((Array.isArray(references) ? references : [references]).filter(Boolean))];
  if (!values.length) return Promise.resolve(null);
  return prisma.donation.findFirst({
    where: { paymentProvider: "payhero", OR: [{ providerReference: { in: values } }, { providerMerchantReference: { in: values } }] },
  });
}

export function findPendingMpesaDonationsBefore(cutoff, take = 100) {
  return prisma.donation.findMany({
    where: {
      status: "pending",
      paymentProvider: "mpesa",
      updatedAt: { lte: cutoff },
    },
    select: { id: true },
    orderBy: { updatedAt: "asc" },
    take,
  });
}

export function findPendingPesapalDonationsBefore(cutoff, take = 100) {
  return prisma.donation.findMany({
    where: {
      status: "pending",
      paymentProvider: "pesapal",
      updatedAt: { lte: cutoff },
    },
    select: { id: true },
    orderBy: { updatedAt: "asc" },
    take,
  });
}

export function findPendingPayHeroDonationsBefore(cutoff, take = 100) {
  return prisma.donation.findMany({
    where: { status: "pending", paymentProvider: "payhero", updatedAt: { lte: cutoff } },
    select: { id: true }, orderBy: { updatedAt: "asc" }, take,
  });
}

export function findDonationForMpesaReconciliation(id) {
  return prisma.donation.findUnique({
    where: { id },
    select: { id: true, campaignId: true, status: true, paymentProvider: true, providerReference: true, amountCents: true, chargeAmountCents: true },
  });
}

export function findDonationForPesapalReconciliation(id) {
  return prisma.donation.findUnique({
    where: { id },
    select: {
      id: true,
      campaignId: true,
      status: true,
      paymentProvider: true,
      providerReference: true,
      providerMerchantReference: true,
      amountCents: true,
      chargeAmountCents: true,
    },
  });
}

export function findDonationForPayHeroReconciliation(id) {
  return prisma.donation.findUnique({
    where: { id },
    select: { id: true, campaignId: true, status: true, paymentProvider: true, providerReference: true, providerMerchantReference: true, amountCents: true, chargeAmountCents: true },
  });
}

export function touchPendingDonationForMpesaReconciliation(id, now = new Date()) {
  return prisma.donation.updateMany({
    where: { id, status: "pending", paymentProvider: "mpesa" },
    data: { updatedAt: now },
  });
}

export function touchPendingDonationForPesapalReconciliation(id, now = new Date()) {
  return prisma.donation.updateMany({
    where: { id, status: "pending", paymentProvider: "pesapal" },
    data: { updatedAt: now },
  });
}

export async function updateDonationStatusIfCurrent(id, currentStatus, nextStatus, providerReceipt) {
  if (nextStatus === "confirmed") {
    return prisma.$transaction(async (tx) => {
      const before = await tx.donation.findUnique({ where: { id } });
      if (!before) return null;
      // Serialize with cancellation so late payments also enter refund review.
      await tx.$queryRaw`SELECT id FROM "Campaign" WHERE id = ${before.campaignId} FOR UPDATE`;
      const changed = await tx.donation.updateMany({ where: { id, status: currentStatus }, data: { status: nextStatus, confirmedAt: new Date(), ...(providerReceipt ? { providerReceipt } : {}) } });
      if (!changed.count) return null;
      const campaign = await tx.campaign.findUnique({ where: { id: before.campaignId }, select: { status: true } });
      if (campaign?.status === "cancelled") {
        const dispute = await tx.fundraisingDispute.upsert({ where: { donationId: id }, update: {}, create: { donationId: id, openedById: before.donorId || "system", reason: "Payment confirmed after campaign cancellation" } });
        await tx.auditLog.create({ data: { campaignId: before.campaignId, entityType: "FUNDRAISING_DISPUTE", entityId: dispute.id, action: "LATE_PAYMENT_REFUND_REVIEW", details: { actorType: "SYSTEM", donationId: id } } });
      }
      return tx.donation.findUnique({ where: { id } });
    });
  }
  const now = new Date();
  const result = await prisma.donation.updateMany({
    where: { id, status: currentStatus },
    data: {
      status: nextStatus,
      ...(nextStatus === "confirmed" ? { confirmedAt: now } : {}),
      ...(nextStatus === "refunded" ? { refundedAt: now } : {}),
      ...(providerReceipt ? { providerReceipt } : {}),
    },
  });

  if (result.count !== 1) return null;
  return prisma.donation.findUnique({ where: { id } });
}

export async function saveDonationProviderReference(id, paymentProvider, providerReference) {
  const result = await prisma.donation.updateMany({
    where: { id, status: "pending", paymentProvider },
    data: { providerReference },
  });
  if (result.count !== 1) return null;
  return prisma.donation.findUnique({ where: { id } });
}

export async function saveDonationPesapalMerchantReference(id, merchantReference) {
  const result = await prisma.donation.updateMany({
    where: { id, status: "pending", paymentProvider: "pesapal", providerMerchantReference: null },
    data: { providerMerchantReference: merchantReference },
  });
  if (!result.count) return null;
  return prisma.donation.findUnique({ where: { id } });
}

export async function saveDonationPayHeroMerchantReference(id, merchantReference) {
  const result = await prisma.donation.updateMany({
    where: { id, status: "pending", paymentProvider: "payhero", providerMerchantReference: null },
    data: { providerMerchantReference: merchantReference },
  });
  if (!result.count) return null;
  return prisma.donation.findUnique({ where: { id } });
}

export async function saveDonationPesapalCheckout(id, merchantReference, trackingId, checkoutUrl) {
  const result = await prisma.donation.updateMany({
    // A verified callback may settle the donation before submitOrder returns.
    // Save checkout metadata without changing that terminal payment status.
    where: { id, paymentProvider: "pesapal", providerMerchantReference: merchantReference, OR: [{ providerReference: null }, { providerReference: trackingId }] },
    data: { providerReference: trackingId, providerCheckoutUrl: checkoutUrl },
  });
  if (!result.count) return null;
  return prisma.donation.findUnique({ where: { id } });
}

export async function saveDonationPayHeroCheckout(id, merchantReference, providerReference) {
  const result = await prisma.donation.updateMany({
    where: { id, paymentProvider: "payhero", providerMerchantReference: merchantReference, OR: [{ providerReference: null }, { providerReference }] },
    data: { providerReference },
  });
  if (!result.count) return null;
  return prisma.donation.findUnique({ where: { id } });
}
