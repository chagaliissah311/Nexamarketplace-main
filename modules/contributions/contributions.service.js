import prisma from "@/lib/prisma";
import { isDbConnectionError, withDbRetry } from "@/lib/prisma";
import { uploadPdfToR2, deleteR2Object, isR2FileId, parseR2FileId } from "@/lib/r2.js";
import { createNotification } from "@/modules/notifications/index.js";
import logger from "@/lib/logger";
import { getPayHeroTransactionStatus } from "@/lib/payhero";
import {
  attachContributionCheckout,
  findContributorProfiles,
  findDownloadableContribution,
  findInstitutionByName,
  findLatestContributionOrder,
  recordContributionDownload,
  updateContribution,
  listContributorProfiles,
  countContributionsByContributor,
  listRecentContributionsForAdmin,
} from "./contributions.repository.js";

export function isContributionDatabaseError(error) { return isDbConnectionError(error); }

export async function resolveContributorInstitution(name) {
  const institutionName = String(name || "").trim();
  if (!institutionName) throw new Error("Please select an institution");
  const institution = await findInstitutionByName(institutionName);
  if (!institution) throw new Error("Select an institution from the available list");
  return institution.name;
}

export async function enrichContributionsWithProfiles(items) {
  const ids = [...new Set(items.map((item) => item.contributorId).filter(Boolean))];
  if (!ids.length) return items;
  const profiles = Object.fromEntries((await findContributorProfiles(ids)).map((profile) => [profile.userId, profile]));
  return items.map((item) => ({
    ...item,
    contributor: item.contributor ? {
      ...item.contributor,
      role: profiles[item.contributorId]?.role,
      verified: profiles[item.contributorId]?.verified || false,
    } : null,
  }));
}

export function updateOwnedContribution(id, input) {
  return updateContribution(id, {
    title: input.title,
    description: input.description,
    price: input.price,
    isFree: input.isFree,
  });
}

export function archiveContribution(id) {
  return updateContribution(id, { isArchived: true, status: "ARCHIVED" });
}

export async function authorizeContributionDownload(contributionId, userId) {
  const contribution = await findDownloadableContribution(contributionId);
  if (!contribution) return { reason: "NOT_FOUND" };
  const order = await findLatestContributionOrder(contributionId, userId, true);
  if (!order) return { reason: "PAYMENT_REQUIRED" };
  return { contribution, order };
}

export function registerContributionDownload(contribution, order, userId) {
  return recordContributionDownload(contribution, order, userId);
}

export async function getContributionPaymentStatus(contributionId, userId) {
  const order = await findLatestContributionOrder(contributionId, userId);
  return { paid: Boolean(order?.isPaid), orderId: order?.id || null };
}

export function saveContributionCheckout(orderId, checkoutRequestId, mpesaPhone) {
  return attachContributionCheckout(orderId, checkoutRequestId, mpesaPhone);
}

export async function getContributorProfilesForAdmin() {
  const [profiles, counts] = await Promise.all([listContributorProfiles(), countContributionsByContributor()]);
  const countByUser = Object.fromEntries(counts.map((entry) => [entry.contributorId, entry._count._all]));
  return profiles.map((profile) => ({
    ...profile,
    _count: { contributions: countByUser[profile.userId] || 0 },
  }));
}

export function getContributionsForAdmin() { return listRecentContributionsForAdmin(); }

async function ensureEducationInstitution(name) {
  const institutionName = name?.trim();
  if (!institutionName) return null;

  const existing = await prisma.institution.findFirst({
    where: { name: { equals: institutionName, mode: "insensitive" } },
  });
  if (existing) return existing;

  const baseSlug = institutionName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "institution";

  let slug = baseSlug;
  let suffix = 2;
  while (await prisma.institution.findUnique({ where: { slug } })) {
    slug = `${baseSlug}-${suffix++}`;
  }

  return prisma.institution.create({ data: { name: institutionName, slug } });
}

export async function createContributorApplication(userId, data) {
  const existing = await prisma.contributorApplication.findFirst({ where: { userId } });
  if (existing) {
    if (existing.status === "PENDING") throw new Error("Application already pending");
    if (existing.status === "APPROVED") throw new Error("Already approved as contributor");
    if (existing.status === "REJECTED") {
      return prisma.contributorApplication.update({
        where: { id: existing.id },
        data: {
          ...data,
          status: "PENDING",
          reviewedBy: null,
          reviewedAt: null,
          rejectionReason: null,
        },
      });
    }
    throw new Error("Application was rejected. Contact admin.");
  }

  return prisma.contributorApplication.create({
    data: {
      userId,
      ...data,
    },
  });
}

export async function getContributorProfile(userId, includeFinancials = false) {
  const profile = await prisma.contributorProfile.findUnique({
    where: { userId },
    include: { user: { select: { name: true, email: true, image: true } } },
  });

  const app = await prisma.contributorApplication.findFirst({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    select: { status: true },
  });

  let applicationStatus = app?.status || null;
  if (profile && !applicationStatus && profile.verified) {
    applicationStatus = "APPROVED";
  }

  if (!profile) {
    return {
      userId,
      applicationStatus,
      _meta: { totalContributions: 0, totalDownloads: 0, topDownloads: [] },
    };
  }

  const [contributions, downloadStats] = await Promise.all([
    prisma.contribution.count({ where: { contributorId: userId } }),
    prisma.contributionDownload.aggregate({
      where: { contribution: { contributorId: userId } },
      _sum: { amountPaid: true, contributorEarning: true },
      _count: { _all: true },
    }),
  ]);

  const topDownloads = await prisma.contribution.findMany({
    where: { contributorId: userId, status: "APPROVED" },
    orderBy: { downloads: "desc" },
    take: 5,
    select: { id: true, title: true, downloads: true, revenue: true },
  });

  const serializedTopDownloads = topDownloads.map(item => ({
    ...item,
    revenue: item.revenue ? Number(item.revenue) : 0,
  }));

  const meta = {
    totalContributions: contributions,
    totalDownloads: downloadStats._count._all,
    topDownloads: serializedTopDownloads,
  };

  if (includeFinancials) {
    meta.totalEarnings = downloadStats._sum.contributorEarning ? Number(downloadStats._sum.contributorEarning) : 0;
    meta.totalRevenue = downloadStats._sum.amountPaid ? Number(downloadStats._sum.amountPaid) : 0;
  }

  return {
    ...profile,
    applicationStatus,
    _meta: meta,
  };
}

export async function getContributorApplications() {
  return prisma.contributorApplication.findMany({
    orderBy: { createdAt: "desc" },
    include: { user: { select: { name: true, email: true, image: true } } },
  });
}

export async function approveContributorApplication(applicationId, reviewedBy) {
  const app = await prisma.contributorApplication.findUnique({
    where: { id: applicationId },
  });

  if (!app) throw new Error("Application not found");

  const [profile] = await prisma.$transaction([
    prisma.contributorProfile.upsert({
      where: { userId: app.userId },
      create: {
        userId: app.userId,
        role: app.role,
        institution: app.institution,
        department: app.department,
        studentId: app.studentId,
        staffId: app.staffId,
        verified: true,
        verifiedAt: new Date(),
        verifiedBy: reviewedBy,
      },
      update: {
        role: app.role,
        institution: app.institution,
        department: app.department,
        verified: true,
        verifiedAt: new Date(),
        verifiedBy: reviewedBy,
      },
    }),
    prisma.contributorApplication.update({
      where: { id: applicationId },
      data: { status: "APPROVED", reviewedBy, reviewedAt: new Date() },
    }),
  ]);

  await createNotification({
    userId: app.userId,
    type: "CONTRIBUTOR_APPROVED",
    title: "Contributor Application Approved",
    body: `Welcome to the NexaAfriqa Contributor Portal! You can now upload study materials.`,
  });

  // Keep the Education directory in step with approved contributor accounts.
  // Their reviewed institution becomes a destination for approved materials.
  await ensureEducationInstitution(app.institution);

  return profile;
}

export async function rejectContributorApplication(applicationId, reason, reviewedBy) {
  const app = await prisma.contributorApplication.findUnique({
    where: { id: applicationId },
  });

  if (!app) throw new Error("Application not found");

  const updated = await prisma.contributorApplication.update({
    where: { id: applicationId },
    data: {
      status: "REJECTED",
      rejectionReason: reason,
      reviewedBy,
      reviewedAt: new Date(),
    },
  });

  await createNotification({
    userId: app.userId,
    type: "CONTRIBUTOR_REJECTED",
    title: "Contributor Application Update",
    body: reason || "Your application was not approved. Please review the requirements.",
  });

  return updated;
}

export async function createContribution(userId, data, file) {
  const profile = await prisma.contributorProfile.findFirst({
    where: { userId, verified: true },
  });

  if (!profile) throw new Error("Contributor profile not found or not verified");
  if (!profile.institution) throw new Error("A verified institution is required before uploading materials");
  await ensureEducationInstitution(profile.institution);

  const key = `contributions/${userId}/${Date.now()}-${(file.name || "contribution").replace(/[^a-zA-Z0-9._-]/g, "_")}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  if (!buffer || buffer.length < 5 || buffer.toString("utf8", 0, 5) !== "%PDF-") {
    throw new Error("Uploaded file does not appear to be a valid PDF");
  }

  let finalBuffer = buffer
  let watermarkFileId = null
  let watermarkPdfUrl = null

  if (!data.isFree && profile.role === "CLASS_REP") {
    try {
      const { addWatermarkToPdf } = await import("./pdfWatermark.service.js")
      const watermarked = await addWatermarkToPdf(buffer, `NexaAfriqa - ${profile.user?.name || "Contributor"}`)
      finalBuffer = watermarked
      watermarkFileId = `r2:${key}`
      try {
        watermarkPdfUrl = await uploadPdfToR2(finalBuffer, key)
        logger.info({ key }, "PDF uploaded to R2")
      } catch (r2Err) {
        logger.error({ err: r2Err, key }, "R2 upload failed for watermarked PDF")
        throw r2Err
      }
    } catch (err) {
      logger.error({ err, key }, "Watermarking or R2 upload failed")
      throw err
    }
  } else {
    try {
      watermarkPdfUrl = await uploadPdfToR2(finalBuffer, key)
      watermarkFileId = `r2:${key}`
      logger.info({ key }, "PDF uploaded to R2")
    } catch (r2Err) {
      logger.error({ err: r2Err, key }, "R2 upload failed for PDF")
      throw r2Err
    }
  }

  const contribution = await prisma.contribution.create({
    data: {
      contributorId: userId,
      title: data.title,
      description: data.description,
      courseCode: data.courseCode,
      courseName: data.courseName,
      // Contributors are limited to the institution verified by the admin.
      institution: profile.institution,
      semester: data.semester,
      year: data.year,
      fileName: file.name || "document.pdf",
      fileSize: file.size || 0,
      fileUrl: watermarkPdfUrl,
      fileId: watermarkFileId,
      watermarkPdfUrl: watermarkPdfUrl,
      watermarkFileId: watermarkFileId,
      price: data.price || 0,
      isFree: data.isFree || false,
      status: "APPROVED",
    },
  });

  await prisma.contributionVersion.create({
    data: {
      contributionId: contribution.id,
      version: 1,
      fileName: contribution.fileName,
      fileSize: contribution.fileSize,
      fileUrl: contribution.fileUrl,
      fileId: contribution.fileId,
      changelog: "Initial version",
    },
  });

  return contribution;
}

export async function getContributions(filters = {}) {
  const where = { isArchived: false };

  if (filters.status) where.status = filters.status;
  if (filters.courseCode) where.courseCode = { contains: filters.courseCode, mode: "insensitive" };
  if (filters.institution) where.institution = { contains: filters.institution, mode: "insensitive" };
  if (filters.contributorId) where.contributorId = filters.contributorId;
  if (filters.isFree === true) where.isFree = true;
  if (filters.isFree === false) where.isFree = false;

  if (filters.search) {
    where.OR = [
      { title: { contains: filters.search, mode: "insensitive" } },
      { description: { contains: filters.search, mode: "insensitive" } },
      { fileName: { contains: filters.search, mode: "insensitive" } },
      { courseCode: { contains: filters.search, mode: "insensitive" } },
      { courseName: { contains: filters.search, mode: "insensitive" } },
    ];
  }

  const page = Math.max(1, Number(filters.page) || 1);
  const maxPageSize = Math.min(Math.max(Number(filters.maxPageSize) || 100, 1), 5000);
  const pageSize = Math.min(Math.max(Number(filters.pageSize) || 24, 1), maxPageSize);

  const [items, total] = await Promise.all([
    withDbRetry(() =>
      prisma.contribution.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize + 1,
        include: {
          contributor: { select: { name: true, image: true, role: true } },
        },
      })
    ),
    withDbRetry(() => prisma.contribution.count({ where })),
  ]);

  const hasMore = items.length > pageSize;
  if (hasMore) items.pop();

  return { items, page, pageSize, total, hasMore, totalPages: Math.ceil(total / pageSize) };
}

export async function getContributionById(id) {
  const contribution = await prisma.contribution.findUnique({
    where: { id },
    include: {
      contributor: { select: { name: true, image: true, email: true } },
      versions: { orderBy: { version: "desc" } },
      downloadRecords: { orderBy: { createdAt: "desc" }, take: 20 },
    },
  });

  return contribution;
}

export async function updateContributionStatus(id, status, rejectionReason, reviewedBy) {
  const contribution = await prisma.contribution.findUnique({ where: { id } });
  if (!contribution) throw new Error("Contribution not found");

  const updated = await prisma.contribution.update({
    where: { id },
    data: {
      status,
      rejectionReason: status === "REJECTED" ? rejectionReason : null,
      isArchived: status === "ARCHIVED",
    },
  });

  const notificationType = status === "APPROVED" ? "CONTRIBUTION_APPROVED" : "CONTRIBUTION_REJECTED";

  await createNotification({
    userId: contribution.contributorId,
    type: notificationType,
    title: status === "APPROVED" ? "Contribution Approved" : "Contribution Update",
    body: status === "APPROVED"
      ? `"${contribution.title}" is now live on NexaAfriqa.`
      : rejectionReason || `Your contribution "${contribution.title}" was not approved.`,
  });

  return updated;
}

export async function uploadContributionVersion(userId, contributionId, file, changelog) {
  const contribution = await prisma.contribution.findUnique({
    where: { id: contributionId },
  });

  if (!contribution || contribution.contributorId !== userId) {
    throw new Error("Contribution not found or unauthorized");
  }

  if (contribution.status !== "APPROVED") {
    throw new Error("Only approved contributions can be versioned");
  }

  const oldFileId = contribution.fileId;
  const key = `contributions/${userId}/${contribution.id}-v${contribution.currentVersion + 1}-${(file.name || "document").replace(/[^a-zA-Z0-9._-]/g, "_")}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  const newFileUrl = await uploadPdfToR2(buffer, key);
  const newFileId = `r2:${key}`;

  const newVersion = contribution.currentVersion + 1;

  const [updatedContribution, version] = await prisma.$transaction([
    prisma.contribution.update({
      where: { id: contributionId },
      data: {
        fileUrl: newFileUrl,
        fileId: newFileId,
        currentVersion: newVersion,
      },
    }),
    prisma.contributionVersion.create({
      data: {
        contributionId,
        version: newVersion,
        fileName: file.name || contribution.fileName,
        fileSize: file.size || 0,
        fileUrl: newFileUrl,
        fileId: newFileId,
        changelog: changelog || `Version ${newVersion}`,
      },
    }),
  ]);

  if (oldFileId && isR2FileId(oldFileId)) {
    try {
      await deleteR2Object(parseR2FileId(oldFileId));
    } catch (err) {
      logger.warn({ err, oldFileId }, "Failed to delete old contribution version from R2");
    }
  }

  return { contribution: updatedContribution, version };
}

export async function createContributionOrder(contributionId, userId, paymentMethod, amount) {
  const contribution = await prisma.contribution.findUnique({ where: { id: contributionId } });
  if (!contribution) throw new Error("Contribution not found");

  const profile = contribution.contributorId
    ? await prisma.contributorProfile.findFirst({ where: { userId: contribution.contributorId } })
    : null;

  if (!profile) throw new Error("Contributor profile required");

  const platformFeeRate = 0.10;
  const contributorEarning = Math.round((amount - amount * platformFeeRate) * 100) / 100;

  let microCommission = 0;
  if (profile.role === "CLASS_REP" && amount > 0) {
    microCommission = Math.min(10, Math.max(5, Math.round(amount * 0.05 * 100) / 100));
  }

  const finalContributorEarning = Math.round((contributorEarning + microCommission) * 100) / 100;

  const [order] = await prisma.$transaction([
    prisma.contributionOrder.create({
      data: {
        contributionId,
        userId,
        amount,
        platformFee: Math.round(amount * platformFeeRate * 100) / 100,
        contributorEarning: finalContributorEarning,
        paymentMethod,
      },
    }),
    prisma.contributionDownload.create({
      data: {
        contributionId,
        userId,
        amountPaid: amount,
        contributorEarning: finalContributorEarning,
        paymentMethod,
      },
    }),
    prisma.contribution.update({
      where: { id: contributionId },
      data: {
        downloads: { increment: 1 },
        revenue: { increment: finalContributorEarning },
      },
    }),
    prisma.contributorProfile.update({
      where: { userId: contribution.contributorId },
      data: {
        totalEarnings: { increment: finalContributorEarning },
        totalDownloads: { increment: 1 },
      },
    }),
  ]);

  return order;
}

export async function createPendingContributionOrder(contributionId, userId, paymentMethod) {
  const contribution = await prisma.contribution.findFirst({
    where: { id: contributionId, status: "APPROVED", isArchived: false },
  });
  if (!contribution) throw new Error("Study material not found");
  const amount = 10;
  const profile = contribution.contributorId
    ? await prisma.contributorProfile.findFirst({ where: { userId: contribution.contributorId } })
    : null;
  if (!profile) throw new Error("Contributor profile required");
  const contributorEarning = Math.round((amount * 0.90 + Math.min(10, Math.max(5, Math.round(amount * 0.05 * 100) / 100))) * 100) / 100;
  return prisma.contributionOrder.create({
    data: { contributionId, userId, amount, platformFee: Math.round(amount * 0.10 * 100) / 100, contributorEarning, paymentMethod },
  });
}

export async function markContributionOrderPaid(orderId, mpesaReceipt) {
  return prisma.contributionOrder.update({
    where: { id: orderId },
    data: { isPaid: true, mpesaReceipt },
  });
}
export async function prepareContributionPesapalCheckout(orderId, userId) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
  return { email: user?.email || "", saveTracking: (trackingId, merchantReference) => prisma.contributionOrder.update({ where: { id: orderId }, data: { pesapalTrackingId: trackingId, pesapalMerchantReference: merchantReference } }) };
}

export function saveContributionPayHeroMerchantReference(orderId, userId, merchantReference) {
  return prisma.contributionOrder.updateMany({
    where: { id: orderId, userId, paymentMethod: "PAYHERO", isPaid: false, payheroMerchantReference: null },
    data: { payheroMerchantReference: merchantReference },
  });
}

export function saveContributionPayHeroReference(orderId, merchantReference, providerReference) {
  return prisma.contributionOrder.updateMany({
    where: { id: orderId, paymentMethod: "PAYHERO", payheroMerchantReference: merchantReference, OR: [{ payheroReference: null }, { payheroReference: providerReference }] },
    data: { payheroReference: providerReference },
  });
}

export async function requestPayout(userId, amount) {
  const result = await prisma.$transaction(async (tx) => {
    const profile = await tx.contributorProfile.findFirst({
      where: { userId, verified: true },
    });

    if (!profile) throw new Error("Contributor profile not found or not verified");

    const currentBalance = profile.totalEarnings;
    if (amount > currentBalance) throw new Error("Insufficient earnings balance");

    const fee = 50;
    const netAmount = Math.round((amount - fee) * 100) / 100;

    const payout = await tx.contributorPayout.create({
      data: {
        userId,
        amount,
        fee,
        netAmount,
      },
    });

    await tx.contributorProfile.update({
      where: { userId },
      data: { totalEarnings: { decrement: amount } },
    });

    return payout;
  });

  return result;
}

export async function flagContribution(contributionId, reportedBy, reason) {
  const contribution = await prisma.contribution.findUnique({ where: { id: contributionId } });
  if (!contribution) throw new Error("Contribution not found");

  const report = await prisma.contributorReport.create({
    data: {
      contributionId,
      reportedBy,
      reason,
    },
  });

  await prisma.contribution.update({
    where: { id: contributionId },
    data: { status: "FLAGGED" },
  });

  return report;
}

export async function settlePayHeroContribution(references) {
  const values = [...new Set((Array.isArray(references) ? references : [references]).filter((value) => typeof value === "string" && value))];
  if (!values.length) return null;
  const order = await prisma.contributionOrder.findFirst({
    where: { paymentMethod: "PAYHERO", OR: [{ payheroReference: { in: values } }, { payheroMerchantReference: { in: values } }] },
  });
  if (!order) return null;
  if (order.isPaid) return { settled: true, alreadyPaid: true, contributionOrderId: order.id };
  if (!order.payheroMerchantReference) return { settled: false, status: "PENDING", contributionOrderId: order.id };

  const lookupReference = order.payheroReference || values.find((value) => value !== order.payheroMerchantReference) || order.payheroMerchantReference;
  let payload;
  try { payload = await getPayHeroTransactionStatus(lookupReference); }
  catch (error) {
    if (error.status === 404) return { settled: false, status: "PENDING", contributionOrderId: order.id };
    throw error;
  }
  const result = payload?.response || payload?.data || payload || {};
  const externalReference = result.ExternalReference || result.external_reference;
  const providerReference = result.reference || result.Reference;
  if (externalReference !== order.payheroMerchantReference || (order.payheroReference && providerReference && providerReference !== order.payheroReference)) {
    return { settled: false, reason: "PAYMENT_REFERENCE_MISMATCH", contributionOrderId: order.id };
  }
  const status = String(result.Status || result.status || "").toUpperCase();
  if (["FAILED", "CANCELLED"].includes(status)) return { settled: false, status: "FAILED", contributionOrderId: order.id };
  if (!["SUCCESS", "SUCCESSFUL", "COMPLETED"].includes(status)) return { settled: false, status: "PENDING", contributionOrderId: order.id };
  const receivedAmount = Number(result.Amount ?? result.amount);
  if (!Number.isFinite(receivedAmount) || Math.abs(receivedAmount - Number(order.amount)) > 0.01) return { settled: false, reason: "AMOUNT_MISMATCH", contributionOrderId: order.id };

  const receipt = result.MpesaReceiptNumber || result.provider_reference || result.ProviderReference;
  const contribution = await prisma.contribution.findUnique({ where: { id: order.contributionId }, select: { contributorId: true } });
  if (!contribution?.contributorId) return { settled: false, reason: "CONTRIBUTOR_NOT_FOUND", contributionOrderId: order.id };
  const settled = await prisma.$transaction(async (tx) => {
    const claimed = await tx.contributionOrder.updateMany({ where: { id: order.id, paymentMethod: "PAYHERO", isPaid: false }, data: { isPaid: true, mpesaReceipt: receipt || undefined, payheroReference: providerReference || order.payheroReference || undefined } });
    if (!claimed.count) return false;
    await tx.contributionDownload.create({ data: { contributionId: order.contributionId, userId: order.userId, amountPaid: order.amount, contributorEarning: order.contributorEarning, paymentMethod: "PAYHERO", orderId: order.id } });
    await tx.contribution.update({ where: { id: order.contributionId }, data: { downloads: { increment: 1 }, revenue: { increment: order.contributorEarning } } });
    await tx.contributorProfile.update({ where: { userId: contribution.contributorId }, data: { totalEarnings: { increment: order.contributorEarning }, totalDownloads: { increment: 1 } } });
    return true;
  });
  return { settled, alreadyPaid: !settled, contributionOrderId: order.id };
}
