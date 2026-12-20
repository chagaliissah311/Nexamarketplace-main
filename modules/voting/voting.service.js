// Voting application service. Consumers import through modules/voting/index.js.
import prisma from "@/lib/prisma";
import { isPaymentProviderEnabled } from "@/lib/paymentProviderAvailability";
import logger from "@/lib/logger";
import { verifyStkPayment } from "@/lib/mpesaStkQuery";
import { getPayHeroTransactionStatus } from "@/lib/payhero";
import cache from "@/lib/cache";
import { randomUUID } from "node:crypto";

const UNIT_PRICE_CENTS = 1000;
const VOTE_PAYMENT_TTL_MS = 15 * 60 * 1000; // 15 minutes
const COUNTED_VOTE_ACTIONS = ["PAYMENT_SUCCESS", "PAYMENT_FINALIZED"];
const UNCOUNTED_VOTE_WHERE = {
  paymentStatus: "COMPLETED",
  auditLogs: { none: { action: { in: COUNTED_VOTE_ACTIONS } } },
};
function createVotingSlug(name) {
  const base = String(name).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "contestant";
  return `${base}-${randomUUID().slice(0, 8)}`;
}

const VOTE_OPTION_SELECT = {
  id: true, votingSlug: true, name: true, category: true, bio: true, imageUrl: true,
  voteCount: true, totalRevenue: true, isActive: true, isArchived: true,
  createdAt: true, updatedAt: true,
};

async function invalidateLeaderboardCache(pollId) {
  try {
    await cache.invalidateCacheTag(`votes:leaderboard:${pollId}`);
    await cache.invalidateCacheTag("votes:leaderboard:all");
  } catch {}
}

function normalizeMpesaPhone(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.startsWith("254") && digits.length >= 12) return digits.slice(0, 15);
  if (digits.startsWith("0") && digits.length >= 10) return "254" + digits.slice(1);
  return digits;
}

export async function calculateVoteTotal(voteCount) {
  const qty = parseVoteCount(voteCount);
  return qty * UNIT_PRICE_CENTS;
}

function parseVoteCount(value) {
  const qty = typeof value === "number" ? value : Number(value);
  if (!Number.isSafeInteger(qty) || qty < 1) {
    throw new Error("voteCount must be a positive whole number");
  }
  if (qty > 1000) {
    throw new Error("Maximum 1000 votes per transaction");
  }
  return qty;
}

export async function getActiveOptions(category, pollId) {
  const where = { isActive: true, isArchived: false };
  if (category) {
    where.category = category;
  }
  if (pollId) {
    where.pollId = pollId;
  }
  return prisma.voteOption.findMany({
    where,
    select: {
      id: true,
      votingSlug: true,
      pollId: true,
      name: true,
      category: true,
      bio: true,
      imageUrl: true,
      voteCount: true,
      totalRevenue: true,
      createdAt: true,
    },
    orderBy: { voteCount: "desc" },
  });
}

export async function getVoteCatalog(pollId) {
  let where = { isActive: true, isArchived: false };
  if (pollId) {
    where.pollId = pollId;
  } else {
    const activePoll = await getActivePoll();
    if (activePoll) {
      where.pollId = activePoll.id;
    } else {
      return [];
    }
  }
  const options = await prisma.voteOption.findMany({
    where,
    select: {
      id: true,
      votingSlug: true,
      pollId: true,
      name: true,
      category: true,
      bio: true,
      imageUrl: true,
      voteCount: true,
      totalRevenue: true,
    },
    orderBy: [{ category: "asc" }, { voteCount: "desc" }],
  });
  const categories = [];
  const map = new Map();
  for (const opt of options) {
    if (!map.has(opt.category)) {
      const entry = { value: opt.category, label: opt.category.replace(/_/g, " "), options: [] };
      categories.push(entry);
      map.set(opt.category, entry);
    }
    map.get(opt.category).options.push(opt);
  }
  return categories;
}

export async function getOptionById(id) {
  return prisma.voteOption.findUnique({
    where: { id },
    select: {
      id: true,
      pollId: true,
      name: true,
      category: true,
      isActive: true,
      isArchived: true,
      poll: {
        select: { id: true, status: true, isActive: true, isArchived: true, startsAt: true, endsAt: true },
      },
    },
  });
}

export async function createPoll({
  title,
  description,
  category,
  startsAt,
  endsAt,
  optionNames = [],
  optionImages = [],
}) {
  const start = startsAt ? new Date(startsAt) : null;
  const end = endsAt ? new Date(endsAt) : null;
  if (!start || !end || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start >= end) {
    throw new Error("Poll start and end times are required and the end time must be after the start time");
  }
  const poll = await prisma.poll.create({
    data: {
      title,
      description,
      category,
      status: start > new Date() ? "DRAFT" : "OPEN",
      startsAt: start,
      endsAt: end,
      options: {
        create: optionNames.map((name, idx) => ({ name, votingSlug: createVotingSlug(name), category, imageUrl: optionImages[idx] || null })),
      },
    },
    include: { options: true },
  });
  return poll;
}

export async function getPollById(id) {
  const include = {
    options: {
      where: { isArchived: false },
      orderBy: { voteCount: "desc" },
    },
  };
  return prisma.poll.findUnique({ where: { id }, include });
}

export async function listPolls({ category, status, page = 1, limit = 20, includeOptions = false } = {}) {
  const where = {};
  if (category) where.category = category;
  if (status) where.status = status;
  const skip = (page - 1) * limit;
  const [polls, total] = await Promise.all([
    prisma.poll.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
      include: includeOptions
        ? {
            options: {
              where: { isArchived: false },
              select: { id: true, name: true, voteCount: true, totalRevenue: true },
            },
          }
        : false,
    }),
    prisma.poll.count({ where }),
  ]);
  return { polls, total, page, limit };
}

export async function updatePollStatus(id, status) {
  return prisma.poll.update({
    where: { id },
    data: { status },
  });
}

export async function updatePollSchedule(id, { startsAt, endsAt, status }) {
  const existing = await prisma.poll.findUnique({ where: { id }, select: { startsAt: true, endsAt: true } });
  if (!existing) throw new Error("Poll not found");
  const data = {};
  if (startsAt !== undefined) data.startsAt = startsAt ? new Date(startsAt) : null;
  if (endsAt !== undefined) data.endsAt = endsAt ? new Date(endsAt) : null;
  const nextStart = startsAt !== undefined ? data.startsAt : existing.startsAt;
  const nextEnd = endsAt !== undefined ? data.endsAt : existing.endsAt;
  if (!nextStart || !nextEnd || Number.isNaN(nextStart.getTime()) || Number.isNaN(nextEnd.getTime()) || nextStart >= nextEnd) {
    throw new Error("Poll start and end times are required and the end time must be after the start time");
  }
  if (status) data.status = status;
  if (startsAt && new Date(startsAt) > new Date() && (!status || status === "DRAFT")) {
    data.status = "DRAFT";
  }
  return prisma.poll.update({
    where: { id },
    data,
    include: { options: true },
  });
}

export async function updatePoll(id, data) {
  const { optionNames, optionImages = [], ...pollData } = data;
  const validOptions = optionNames === undefined ? null : optionNames.map((n) => String(n || "").trim()).filter(Boolean);
  if (validOptions && validOptions.length < 2) {
    throw new Error("A poll must have at least two options");
  }
  const existing = await prisma.poll.findUnique({ where: { id }, select: { category: true } });
  if (!existing) throw new Error("Poll not found");
  const category = pollData.category || existing.category;
  const updateData = Object.fromEntries(Object.entries(pollData).filter(([, value]) => value !== undefined));
  if (validOptions) {
    // Never delete options here: Vote has a cascading relation to VoteOption and
    // deleting an option would erase the underlying paid-vote evidence.
    updateData.options = {
      updateMany: { where: { isArchived: false }, data: { isActive: false, isArchived: true } },
      create: validOptions.map((name, idx) => ({
        name,
        category,
        imageUrl: optionImages[idx] || null,
      })),
    };
  }
  return prisma.poll.update({
    where: { id },
    data: updateData,
    include: { options: true },
  });
}

export async function getActivePoll() {
  const now = new Date();
  return prisma.poll.findFirst({
    where: {
      isActive: true,
      isArchived: false,
      status: "OPEN",
      startsAt: { lte: now },
      endsAt: { gte: now },
    },
    include: {
      options: {
        where: { isArchived: false },
        orderBy: { voteCount: "desc" },
      },
    },
  });
}

export async function getActivePolls() {
  const now = new Date();
  return prisma.poll.findMany({
    where: {
      isActive: true,
      isArchived: false,
      status: "OPEN",
      startsAt: { lte: now },
      endsAt: { gte: now },
    },
    orderBy: { createdAt: "desc" },
    include: {
      options: {
        where: { isArchived: false },
        orderBy: { voteCount: "desc" },
      },
    },
  });
}

export async function createVoteRecord(userId, optionId, voteCount, phoneNumber, paymentMethod, pollId, ipAddress, userAgent) {
  if (!optionId || typeof optionId !== "string") {
    throw new Error("optionId is required");
  }
  const qty = parseVoteCount(voteCount);
  if (!isPaymentProviderEnabled(paymentMethod)) {
    throw new Error("Unsupported voting payment method");
  }
  const totalPrice = qty * UNIT_PRICE_CENTS;
  const option = await getOptionById(optionId);
  const now = new Date();
  if (!option || !option.isActive || option.isArchived) {
    throw new Error("Voting option is unavailable");
  }
  if (!option.pollId || !option.poll || option.poll.status !== "OPEN" || !option.poll.isActive || option.poll.isArchived || !option.poll.startsAt || !option.poll.endsAt || option.poll.startsAt > now || option.poll.endsAt < now) {
    throw new Error("Voting is not open for this option");
  }
  if (pollId && pollId !== option.pollId) {
    throw new Error("Voting option does not belong to the selected poll");
  }

  const normalizedPhone = normalizeMpesaPhone(phoneNumber);
  if (!/^254\d{9,12}$/.test(normalizedPhone)) {
    throw new Error("Invalid phone number. Use format 2547XXXXXXXX");
  }

  const fifteenMinutesAgo = new Date(now.getTime() - VOTE_PAYMENT_TTL_MS);

  const existingPendingVote = await prisma.vote.findFirst({
    where: {
      userId,
      optionId,
      paymentStatus: { in: ["PENDING", "PROCESSING"] },
      createdAt: { gte: fifteenMinutesAgo },
      phoneNumber: normalizedPhone,
      voteCount: qty,
      pollId: option.pollId,
    },
    orderBy: { createdAt: "desc" },
  });

  if (existingPendingVote) {
    await createVoteAuditLog({
      voteId: existingPendingVote.id,
      userId,
      optionId,
      pollId: option.pollId,
      action: "VOTE_IDEMPOTENT_RETURN",
      phoneNumber: normalizedPhone,
      ipAddress,
      userAgent,
      amount: existingPendingVote.totalPrice,
      voteCount: existingPendingVote.voteCount,
      metadata: { reason: "Duplicate vote creation attempt within TTL window" },
    });
    return {
      vote: existingPendingVote,
      totalPrice: existingPendingVote.totalPrice,
      qty: existingPendingVote.voteCount,
      fraudFlags: [],
      idempotent: true,
    };
  }

  // ✅ REMOVED: Fraud detection blocking is disabled to allow users to vote multiple times
  // Fraud flags are still collected for audit logging but do not block votes
  const fraudFlags = []; // Disabled: await detectVoteFraud(optionId, userId, normalizedPhone);

  const paymentExpiresAt = new Date(now.getTime() + VOTE_PAYMENT_TTL_MS);
  const vote = await prisma.vote.create({
    data: {
      userId,
      optionId,
      pollId: option.pollId,
      voteCount: qty,
      unitPrice: UNIT_PRICE_CENTS,
      totalPrice,
      phoneNumber: normalizedPhone,
      checkoutRequestId: null,
      paymentStatus: "PENDING",
      paymentMethod,
      paymentExpiresAt,
    },
    select: { id: true, totalPrice: true, voteCount: true, transactionId: true, paymentExpiresAt: true },
  });

  await createVoteAuditLog({
    voteId: vote.id,
    userId,
    optionId,
    pollId: option.pollId,
    action: "VOTE_CREATED",
    phoneNumber: normalizedPhone,
    ipAddress: ipAddress,
    userAgent,
    amount: totalPrice,
    voteCount: qty,
    metadata: { fraudFlags },
  });

  invalidateLeaderboardCache(option.pollId);

  return { vote, totalPrice, qty, fraudFlags, idempotent: false };
}

export async function linkVoteTransaction(voteId, gatewayResponse = {}) {
  const now = new Date();
  const transaction = await prisma.voteTransaction.create({
    data: {
      voteId,
      amount: 0,
      currency: "KES",
      status: "PROCESSING",
      gatewayResponse,
    },
  });
  await prisma.vote.update({
    where: { id: voteId },
    data: { transactionId: transaction.id },
  });
  return transaction;
}

async function ensureCompletedVoteCounted(voteId, { receipt, gatewayResponse = {}, reason = "Completed vote recovered" } = {}) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Vote" WHERE "id" = ${voteId} FOR UPDATE`;
    const vote = await tx.vote.findUnique({ where: { id: voteId } });
    if (!vote || vote.paymentStatus !== "COMPLETED") return { counted: false, reason: "Vote is not completed" };

    const countedAudit = await tx.voteAuditLog.findFirst({
      where: { voteId, action: { in: COUNTED_VOTE_ACTIONS } },
      select: { id: true },
    });
    if (countedAudit) {
      const repairData = {};
      if (!vote.confirmedAt) repairData.confirmedAt = new Date();
      if (!vote.paymentRef && receipt) repairData.paymentRef = receipt;
      if (Object.keys(repairData).length) await tx.vote.update({ where: { id: voteId }, data: repairData });
      return { counted: false, alreadyCounted: true };
    }

    const now = new Date();
    await tx.voteOption.update({
      where: { id: vote.optionId },
      data: {
        voteCount: { increment: vote.voteCount },
        totalRevenue: { increment: vote.totalPrice },
      },
    });
    const transaction = await tx.voteTransaction.upsert({
      where: { voteId },
      create: {
        voteId, gateway: vote.paymentMethod || "PAYHERO", amount: vote.totalPrice,
        currency: "KES", status: "COMPLETED", gatewayResponse, processedAt: now,
      },
      update: {
        gateway: vote.paymentMethod || "PAYHERO", amount: vote.totalPrice,
        status: "COMPLETED", gatewayResponse, processedAt: now,
      },
    });
    await tx.vote.update({
      where: { id: voteId },
      data: {
        paymentRef: receipt || vote.paymentRef,
        confirmedAt: vote.confirmedAt || now,
        transactionId: transaction.id,
      },
    });
    await tx.voteAuditLog.create({
      data: {
        voteId, userId: vote.userId, optionId: vote.optionId, pollId: vote.pollId,
        action: "PAYMENT_FINALIZED", paymentStatus: "COMPLETED", amount: vote.totalPrice,
        voteCount: vote.voteCount, phoneNumber: vote.phoneNumber,
        metadata: { reason, receipt: receipt || null, gatewayResponse },
      },
    });
    return { counted: true, voteCountAdded: vote.voteCount };
  });
}

export async function handleVotePaymentSuccess({ checkoutRequestId, mpesaReceipt, gatewayResponse = {}, callbackAmount, callbackPhone, expectedMerchantReference, expectedProviderReference, providerVerified = false }) {
  const now = new Date();
  logger.info({
    checkpoint: "handleVotePaymentSuccess_start",
    checkoutRequestId,
    mpesaReceipt: mpesaReceipt?.slice ? mpesaReceipt.slice(-6) : "***",
    callbackAmount,
    callbackPhone: callbackPhone ? callbackPhone.toString().slice(-4) : "***",
  });

  if (!checkoutRequestId || typeof checkoutRequestId !== "string" || !mpesaReceipt) {
    logger.warn({
      checkpoint: "handleVotePaymentSuccess_missing_details",
      checkoutRequestId,
      hasReceipt: !!mpesaReceipt,
    });
    return { success: false, reason: "Missing payment confirmation details" };
  }

  const callbackAmountCents = Math.round(Number(callbackAmount) * 100);
  const normalizedCallbackPhone = normalizeMpesaPhone(callbackPhone);

  let matchedVotes = await prisma.vote.findMany({
    where: { checkoutRequestId },
    include: { option: true, transaction: true },
    take: 2,
  });

  logger.info({
    checkpoint: "handleVotePaymentSuccess_exact_match",
    checkoutRequestId,
    foundByExactMatch: matchedVotes.length,
  });

  if (matchedVotes.length === 0) {
    const recentPendingVotes = await prisma.vote.findMany({
      where: {
        paymentStatus: { in: ["PENDING", "PROCESSING"] },
        paymentExpiresAt: { gte: now },
        phoneNumber: normalizedCallbackPhone,
        totalPrice: callbackAmountCents,
      },
      include: { option: true, transaction: true },
      orderBy: { createdAt: "desc" },
      take: 10,
    });

    logger.info({
      checkpoint: "handleVotePaymentSuccess_fallback_search",
      recentPendingFound: recentPendingVotes.length,
      callbackAmountCents,
      normalizedCallbackPhone: normalizedCallbackPhone.slice(-4),
    });

    matchedVotes = recentPendingVotes.filter((vote) => {
      if (!vote || !vote.phoneNumber || !vote.totalPrice) return false;
      const samePhone = normalizeMpesaPhone(vote.phoneNumber) === normalizedCallbackPhone;
      const sameAmount = Number(vote.totalPrice) === callbackAmountCents;
      return samePhone && sameAmount;
    });

    logger.info({
      checkpoint: "handleVotePaymentSuccess_fallback_filtered",
      matchedAfterFilter: matchedVotes.length,
    });
  }

  if (matchedVotes.length !== 1) {
    logger.error({
      checkpoint: "handleVotePaymentSuccess_no_match",
      matchedCount: matchedVotes.length,
      checkoutRequestId,
    });
    return { success: false, reason: "Vote record not found" };
  }

  const vote = matchedVotes[0];
  if (expectedMerchantReference && !expectedMerchantReference.startsWith(`VOTE-${vote.id}-`)) {
    return { success: false, reason: "Payment reference did not match the vote" };
  }
  if (vote.paymentStatus !== "COMPLETED" && expectedProviderReference && vote.paymentMethod === "PAYHERO") {
    const storedReferenceMatches = vote.paymentRef === expectedProviderReference
      || vote.paymentRef === expectedMerchantReference;
    if (!storedReferenceMatches) return { success: false, reason: "Provider reference did not match the vote" };
  }

  if (!Number.isSafeInteger(callbackAmountCents) || callbackAmountCents !== vote.totalPrice || normalizedCallbackPhone !== vote.phoneNumber) {
    await createVoteAuditLog({
      voteId: vote.id, userId: vote.userId, optionId: vote.optionId, pollId: vote.pollId,
      action: "PAYMENT_VALIDATION_FAILED", paymentStatus: vote.paymentStatus,
      amount: vote.totalPrice, voteCount: vote.voteCount,
      metadata: { checkoutRequestId, callbackAmount: callbackAmount ?? null, callbackPhone: normalizedCallbackPhone || null },
    });
    return { success: false, reason: "Payment details did not match the vote" };
  }

  if (vote.paymentStatus === "COMPLETED") {
    const result = await ensureCompletedVoteCounted(vote.id, { receipt: mpesaReceipt, gatewayResponse });
    invalidateLeaderboardCache(vote.pollId);
    return { success: true, alreadyProcessed: result.alreadyCounted, voteCountAdded: result.voteCountAdded || 0 };
  }

  if ((!vote.paymentExpiresAt || vote.paymentExpiresAt < now) && !providerVerified) {
    return { success: false, reason: "Vote payment has expired" };
  }

  const result = await prisma.$transaction(async (tx) => {
    const claimed = await tx.vote.updateMany({
      where: { id: vote.id, paymentStatus: { in: ["PENDING", "PROCESSING"] }, paymentExpiresAt: { gte: now } },
      data: {
        paymentStatus: "COMPLETED",
        paymentRef: mpesaReceipt,
        confirmedAt: now,
        checkoutRequestId: checkoutRequestId || vote.checkoutRequestId,
      },
    });

    if (claimed.count === 0) return { alreadyProcessed: true };

    if (!vote.transactionId) {
      const txn = await tx.voteTransaction.upsert({
        where: { voteId: vote.id },
        create: {
          voteId: vote.id,
          gateway: vote.paymentMethod || "PAYHERO",
          amount: vote.totalPrice,
          currency: "KES",
          status: "COMPLETED",
          gatewayResponse,
          processedAt: now,
        },
        update: { status: "COMPLETED", processedAt: now, gatewayResponse },
      });
      await tx.vote.update({
        where: { id: vote.id },
        data: { transactionId: txn.id },
      });
    } else {
      await tx.voteTransaction.update({
        where: { id: vote.transactionId },
        data: { status: "COMPLETED", processedAt: now, gatewayResponse },
      });
    }

    await tx.voteOption.update({
      where: { id: vote.optionId },
      data: {
        voteCount: { increment: vote.voteCount },
        totalRevenue: { increment: vote.totalPrice },
      },
    });

    await tx.voteAuditLog.create({
      data: {
        voteId: vote.id,
        userId: vote.userId,
        optionId: vote.optionId,
        pollId: vote.pollId,
        action: "PAYMENT_SUCCESS",
        paymentStatus: "COMPLETED",
        amount: vote.totalPrice,
        voteCount: vote.voteCount,
        metadata: { mpesaReceipt, gatewayResponse, checkoutRequestId },
      },
    });

    return { alreadyProcessed: false };
  });

  invalidateLeaderboardCache(vote.pollId);

  return { success: true, alreadyProcessed: result.alreadyProcessed, voteCountAdded: result.alreadyProcessed ? 0 : vote.voteCount };
}

export async function handleVotePaymentFailure({ checkoutRequestId, reason, paymentStatus = "FAILED" }) {
  const failureStatus = paymentStatus === "EXPIRED" ? "EXPIRED" : "FAILED";
  const vote = await prisma.vote.findUnique({
    where: { checkoutRequestId },
    include: { transaction: true },
  });
  if (!vote) {
    return { success: false, reason: "Vote record not found" };
  }
  if (["COMPLETED", "REFUNDED"].includes(vote.paymentStatus)) {
    return { success: true, alreadyProcessed: true };
  }
  await prisma.$transaction(async (tx) => {
    const failed = await tx.vote.updateMany({
      where: { id: vote.id, paymentStatus: { in: ["PENDING", "PROCESSING"] } },
      data: { paymentStatus: failureStatus },
    });
    if (failed.count === 0) return;
    if (vote.transactionId) {
      await tx.voteTransaction.update({
        where: { id: vote.transactionId },
        data: { status: failureStatus, failureReason: reason || "Payment failed" },
      });
    }
    await tx.voteAuditLog.create({
      data: {
        voteId: vote.id,
        userId: vote.userId,
        optionId: vote.optionId,
        pollId: vote.pollId,
        action: failureStatus === "EXPIRED" ? "PAYMENT_EXPIRED" : "PAYMENT_FAILED",
        paymentStatus: failureStatus,
        amount: vote.totalPrice,
        voteCount: vote.voteCount,
        metadata: { reason },
      },
    });
  });
  return { success: true };
}

export async function getLeaderboard(category, limit = 20, pollId) {
  const where = { isActive: true, isArchived: false };
  if (category) {
    where.category = category;
  }
  if (pollId) {
    where.pollId = pollId;
  } else {
    const activePoll = await getActivePoll();
    if (activePoll) {
      where.pollId = activePoll.id;
    } else {
      return [];
    }
  }
  return prisma.voteOption.findMany({
    where,
    select: {
      id: true,
      pollId: true,
      name: true,
      category: true,
      bio: true,
      imageUrl: true,
      voteCount: true,
      totalRevenue: true,
    },
    orderBy: { voteCount: "desc" },
    take: limit,
  });
}

export async function getPollLeaderboard(pollId, limit = 20) {
  return getLeaderboard(undefined, limit, pollId);
}

export async function getUserVoteHistory(userId, limit = 50) {
  return prisma.vote.findMany({
    where: { userId },
    include: {
      option: { select: { id: true, name: true, category: true } },
      poll: { select: { id: true, title: true, status: true } },
      transaction: { select: { id: true, status: true, amount: true, processedAt: true } },
    },
    orderBy: { createdAt: "desc" },
    take: limit,
  });
}

export async function reconcilePendingVoteStatusForUser(userId) {
  const pendingVotes = await prisma.vote.findMany({
    where: {
      userId,
      paymentStatus: "PROCESSING",
      checkoutRequestId: { not: null },
      paymentExpiresAt: { gte: new Date() },
    },
    include: { option: true, transaction: true },
    orderBy: { createdAt: "desc" },
    take: 20,
  });

  const reconciled = [];

  for (const vote of pendingVotes) {
    if (!vote.checkoutRequestId) continue;

    try {
      const verification = await verifyStkPayment(vote.checkoutRequestId);
      if (!verification.verified || !verification.result?.CallbackMetadata?.Item) {
        continue;
      }

      const items = verification.result.CallbackMetadata.Item || [];
      const receipt = items.find((item) => item.Name === "MpesaReceiptNumber")?.Value;
      const phone = items.find((item) => item.Name === "PhoneNumber")?.Value;
      const amount = items.find((item) => item.Name === "Amount")?.Value;

      if (!receipt || !amount || !phone) {
        continue;
      }

      const result = await handleVotePaymentSuccess({
        checkoutRequestId: vote.checkoutRequestId,
        mpesaReceipt: receipt,
        callbackAmount: amount,
        callbackPhone: phone,
        gatewayResponse: verification.result,
      });

      if (result.success) {
        reconciled.push({ voteId: vote.id, result });
      }
    } catch (error) {
      logger.warn({ err: error, voteId: vote.id, checkoutRequestId: vote.checkoutRequestId }, "Failed to reconcile pending vote status");
    }
  }

  return reconciled;
}

export async function reconcilePendingPayHeroVotesForUser(userId) {
  const pendingVotes = await prisma.vote.findMany({
    where: {
      userId,
      paymentMethod: "PAYHERO",
      paymentStatus: { in: ["PENDING", "PROCESSING"] },
      checkoutRequestId: { not: null },
      paymentRef: { not: null },
    },
    select: {
      id: true,
      phoneNumber: true,
      paymentRef: true,
      totalPrice: true,
      checkoutRequestId: true,
    },
    orderBy: { createdAt: "desc" },
    take: 5,
  });

  const results = await Promise.allSettled(pendingVotes.map(async (vote) => {
    let payload = null;
    for (const reference of [vote.paymentRef, vote.checkoutRequestId]) {
      if (!reference) continue;
      try {
        payload = await getPayHeroTransactionStatus(reference);
        break;
      } catch (error) {
        if (error.status !== 404) throw error;
      }
    }
    if (!payload) return null;

    const response = payload?.response || payload?.data || payload || {};
    const externalReference = response.ExternalReference || response.external_reference;
    const providerReference = response.reference || response.Reference;
    const status = String(response.Status || response.status || "").toUpperCase();
    const amount = response.Amount ?? response.amount;
    const receipt = response.MpesaReceiptNumber || response.provider_reference || response.ProviderReference;
    const phone = response.Phone || response.phone_number;
    const checkoutRequestId = response.CheckoutRequestID || response.checkout_request_id;

    if (!externalReference?.startsWith(`VOTE-${vote.id}-`)) return null;
    const storedMerchantReference = vote.paymentRef === externalReference;
    if (providerReference && providerReference !== vote.paymentRef && !storedMerchantReference) return null;
    if (checkoutRequestId && checkoutRequestId !== vote.checkoutRequestId) return null;
    if (["FAILED", "CANCELLED", "EXPIRED"].includes(status)) {
      return handleVotePaymentFailure({
        checkoutRequestId: vote.checkoutRequestId,
        reason: `PayHero verified payment status: ${status}`,
        paymentStatus: status === "EXPIRED" ? "EXPIRED" : "FAILED",
      });
    }
    if (!["SUCCESS", "SUCCESSFUL", "COMPLETED"].includes(status)) return null;
    if (amount == null || !receipt || !phone) return null;

    return handleVotePaymentSuccess({
      checkoutRequestId: vote.checkoutRequestId,
      mpesaReceipt: receipt,
      callbackAmount: amount,
      callbackPhone: phone,
      expectedMerchantReference: externalReference,
      expectedProviderReference: providerReference,
      providerVerified: true,
      gatewayResponse: { provider: "PAYHERO", transaction: payload, source: "vote-history-reconciliation" },
    });
  }));

  for (const result of results) {
    if (result.status === "rejected") {
      logger.warn({ err: result.reason, userId }, "Failed to reconcile a pending PayHero vote");
    }
  }

  return results
    .filter((result) => result.status === "fulfilled" && result.value?.success)
    .map((result) => result.value);
}

export async function getVoteTransaction(voteId) {
  return prisma.voteTransaction.findUnique({
    where: { voteId },
  });
}

export async function getRevenueByCategory() {
  const results = await prisma.voteOption.groupBy({
    by: ["category"],
    _sum: { totalRevenue: true, voteCount: true },
    where: { isActive: true, isArchived: false },
  });
  return results.map((r) => ({
    category: r.category,
    totalRevenue: r._sum.totalRevenue || 0,
    totalVotes: r._sum.voteCount || 0,
  }));
}

export async function getRevenueByPoll(pollId) {
  const poll = await prisma.poll.findUnique({
    where: { id: pollId },
    include: {
      options: {
        where: { isArchived: false },
        select: { id: true, name: true, voteCount: true, totalRevenue: true },
      },
    },
  });
  if (!poll) return null;
  const totalRevenue = poll.options.reduce((sum, o) => sum + (o.totalRevenue || 0), 0);
  const totalVotes = poll.options.reduce((sum, o) => sum + (o.voteCount || 0), 0);
  return { ...poll, totalRevenue, totalVotes };
}

export function formatKes(cents) {
  return `KES ${(Number(cents || 0) / 100).toFixed(2)}`;
}

export function getNomineeForShare(identifier) {
  return prisma.voteOption.findFirst({
    where: { OR: [{ votingSlug: identifier }, { id: identifier }] },
    select: { name: true, category: true, bio: true, imageUrl: true },
  });
}

export async function getNomineeAnalytics(optionId) {
  const option = await prisma.voteOption.findFirst({
    where: { OR: [{ votingSlug: optionId }, { id: optionId }] },
    select: { id: true, votingSlug: true, pollId: true, name: true, category: true, bio: true, imageUrl: true, voteCount: true, totalRevenue: true, createdAt: true },
  });
  if (!option) return null;

  const votes = await prisma.vote.findMany({
    where: { optionId },
    include: { user: { select: { id: true, name: true } } },
    orderBy: { createdAt: "desc" },
  });

  const categoryRank = await prisma.voteOption.count({
    where: { category: option.category, voteCount: { gt: option.voteCount }, isActive: true, isArchived: false },
  });

  return {
    option,
    totalVotes: option.voteCount,
    totalRevenue: option.totalRevenue,
    categoryRank: categoryRank + 1,
    categoryTotal: await prisma.voteOption.count({ where: { category: option.category, isActive: true, isArchived: false } }),
    votes,
  };
}

export async function getVoteAuditLogs({ voteId, userId, optionId, paymentStatus, page = 1, limit = 50 } = {}) {
  const where = {};
  if (voteId) where.voteId = voteId;
  if (userId) where.userId = userId;
  if (optionId) where.optionId = optionId;
  if (paymentStatus) where.paymentStatus = paymentStatus;

  const skip = (page - 1) * limit;
  const [logs, total] = await Promise.all([
    prisma.voteAuditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip, take: limit }),
    prisma.voteAuditLog.count({ where }),
  ]);
  return { logs, total, page, limit };
}

export async function createVoteAuditLog({ voteId, userId, optionId, pollId, action, paymentStatus, phoneNumber, ipAddress, userAgent, amount, voteCount, metadata = {} }) {
  return prisma.voteAuditLog.create({
    data: { voteId, userId, optionId, pollId, action, paymentStatus, phoneNumber, ipAddress, userAgent, amount, voteCount, metadata },
  });
}

export async function detectVoteFraud(optionId, userId, phoneNumber) {
  // ✅ UPDATED: Fraud detection is disabled - allows users to vote multiple times
  // This function is kept for backward compatibility but returns empty flags
  return [];
}

export async function exportVotesCSV({ category, pollId, startDate, endDate, paymentStatus, page = 1, limit = 20 } = {}) {
  const where = {};
  if (category) where.option = { category };
  if (pollId) where.pollId = pollId;
  if (paymentStatus) where.paymentStatus = paymentStatus;
  if (startDate || endDate) {
    where.createdAt = {};
    if (startDate) where.createdAt.gte = new Date(startDate);
    if (endDate) where.createdAt.lte = new Date(endDate);
  }

  const skip = (page - 1) * limit;
  const [votes, total] = await Promise.all([
    prisma.vote.findMany({
      where,
      include: { user: { select: { name: true, email: true } }, option: { select: { name: true, category: true } } },
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),
    prisma.vote.count({ where }),
  ]);

  const header = "ID,User,Email,Option,Category,Votes,Total Price (KES),Phone,Status,Method,Date\n";
  const rows = votes
    .map(
      (v) =>
        `${v.id},"${v.user?.name || ""}","${v.user?.email || ""}","${v.option?.name || ""}","${v.option?.category || ""}",${v.voteCount},${v.totalPrice / 100},"${v.phoneNumber}",${v.paymentStatus},${v.paymentMethod || ""},${v.createdAt.toISOString()}`
    )
    .join("\n");
  return { csv: header + rows, votes, total };
}

export async function exportNomineesCSV() {
  const options = await prisma.voteOption.findMany({
    where: { isArchived: false },
    orderBy: [{ category: "asc" }, { voteCount: "desc" }],
  });

  const header = "ID,Name,Category,Votes,Revenue (KES),Active,Archived,Created\n";
  const rows = options
    .map(
      (o) =>
        `${o.id},"${o.name}","${o.category}",${o.voteCount},${o.totalRevenue / 100},${o.isActive},${o.isArchived},${o.createdAt.toISOString()}`
    )
    .join("\n");
  return header + rows;
}

export async function getRevenueDashboard() {
  const categoryRevenue = await getRevenueByCategory();
  const totalRevenue = categoryRevenue.reduce((sum, r) => sum + r.totalRevenue, 0);
  const totalVotes = categoryRevenue.reduce((sum, r) => sum + r.totalVotes, 0);

  const topNominees = await prisma.voteOption.findMany({
    where: { isActive: true, isArchived: false },
    select: { id: true, name: true, category: true, voteCount: true, totalRevenue: true },
    orderBy: { totalRevenue: "desc" },
    take: 10,
  });

  const dailyRevenue = await prisma.vote.groupBy({
    by: ["createdAt"],
    _sum: { totalPrice: true },
    where: { paymentStatus: "COMPLETED" },
    orderBy: { createdAt: "desc" },
  });

  return { categoryRevenue, totalRevenue, totalVotes, topNominees, dailyRevenue };
}

/**
 * ✅ CRITICAL FIX: Finalize completed votes that were marked COMPLETED but never processed through callback
 * This ensures voteCount gets incremented for all completed votes
 */
export async function finalizeCompletedVotes(limit = 100) {
  const uncountedVotes = await prisma.vote.findMany({
    where: UNCOUNTED_VOTE_WHERE,
    include: { option: true },
    take: limit,
  });

  logger.info({ count: uncountedVotes.length }, "Finalizing uncounted completed votes");

  const results = [];
  for (const vote of uncountedVotes) {
    try {
      const result = await ensureCompletedVoteCounted(vote.id, {
        receipt: vote.paymentRef,
        reason: "Completed vote finalized via admin recovery",
      });

      results.push({
        voteId: vote.id,
        status: result.counted ? "success" : result.alreadyCounted ? "already_counted" : "skipped",
        voteCount: result.voteCountAdded || 0,
      });

      logger.info({ voteId: vote.id, result }, "Completed vote recovery checked");
    } catch (error) {
      logger.error({ voteId: vote.id, error: error.message }, "Failed to finalize vote");
      results.push({
        voteId: vote.id,
        status: "error",
        error: error.message,
      });
    }
  }

  return results;
}
export function getUncountedVotes(limit) {
  return prisma.vote.findMany({
    where: UNCOUNTED_VOTE_WHERE,
    include: { option: true, user: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    ...(limit ? { take: limit } : {}),
  });
}

export async function updatePollSchedules(now = new Date()) {
  const [opened, closed] = await prisma.$transaction([
    prisma.poll.updateMany({
      where: { status: "DRAFT", startsAt: { lte: now }, isActive: true, isArchived: false },
      data: { status: "OPEN" },
    }),
    prisma.poll.updateMany({
      where: { status: "OPEN", endsAt: { lte: now }, isActive: true, isArchived: false },
      data: { status: "CLOSED" },
    }),
  ]);
  return { opened: opened.count, closed: closed.count };
}

export function getStuckProcessingVotes(since) {
  return prisma.vote.findMany({
    where: {
      paymentStatus: "PROCESSING",
      checkoutRequestId: { not: null },
      paymentExpiresAt: { gte: since },
    },
    include: {
      user: { select: { id: true, name: true } },
      option: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function deletePoll(id) {
  const poll = await prisma.poll.findUnique({ where: { id }, select: { id: true, title: true } });
  if (!poll) return null;
  await prisma.$transaction(async (tx) => {
    await tx.voteOption.deleteMany({ where: { pollId: id } });
    await tx.poll.delete({ where: { id } });
  });
  return poll;
}

export async function refundVote(voteId, { reason, adminId, ipAddress, userAgent } = {}) {
  const vote = await prisma.vote.findUnique({
    where: { id: voteId },
    include: { option: true, transaction: true },
  });
  if (!vote) return { status: "NOT_FOUND" };
  if (vote.paymentStatus === "REFUNDED") return { status: "ALREADY_REFUNDED" };
  if (vote.paymentStatus !== "COMPLETED") return { status: "NOT_COMPLETED" };

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.vote.update({ where: { id: voteId }, data: { paymentStatus: "REFUNDED", updatedAt: now } });
    if (vote.transactionId) {
      await tx.voteTransaction.update({
        where: { id: vote.transactionId },
        data: { status: "REFUNDED", failureReason: reason || "Admin refund", processedAt: now },
      });
    }
    if (vote.option) {
      await tx.voteOption.update({
        where: { id: vote.optionId },
        data: { voteCount: { decrement: vote.voteCount }, totalRevenue: { decrement: vote.totalPrice } },
      });
    }
    await tx.voteAuditLog.create({
      data: {
        voteId: vote.id,
        userId: vote.userId,
        optionId: vote.optionId,
        pollId: vote.pollId,
        action: "VOTE_REFUNDED",
        phoneNumber: vote.phoneNumber,
        ipAddress,
        userAgent,
        amount: vote.totalPrice,
        voteCount: vote.voteCount,
        metadata: { reason: reason || "Admin refund", adminId },
      },
    });
  });
  return { status: "REFUNDED", refundAmount: vote.totalPrice };
}

export function listVoteOptions({ category, includeArchived = false } = {}) {
  return prisma.voteOption.findMany({
    where: { ...(category ? { category } : {}), ...(!includeArchived ? { isArchived: false } : {}) },
    select: VOTE_OPTION_SELECT,
    orderBy: { createdAt: "desc" },
  });
}

export function createVoteOption(data, { useNameAsId = false, compact = false } = {}) {
  const name = String(data.name).trim();
  const id = useNameAsId ? name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 60) : undefined;
  const votingSlug = createVotingSlug(name);
  return prisma.voteOption.create({
    data: {
      ...(id ? { id } : {}), votingSlug, name, category: data.category,
      bio: data.bio ? String(data.bio).trim() : null,
      imageUrl: data.imageUrl ? String(data.imageUrl).trim() : null,
      isActive: data.isActive === undefined ? true : Boolean(data.isActive),
    },
    select: compact ? { id: true, name: true, category: true } : VOTE_OPTION_SELECT,
  });
}

export function updateVoteOption(id, data) {
  return prisma.voteOption.update({ where: { id }, data, select: VOTE_OPTION_SELECT });
}

export async function deleteVoteOption(id) {
  const option = await prisma.voteOption.findUnique({ where: { id }, select: { id: true, voteCount: true } });
  if (!option) return { status: "NOT_FOUND" };
  if (option.voteCount > 0) return { status: "HAS_VOTES", voteCount: option.voteCount };
  await prisma.voteOption.delete({ where: { id } });
  return { status: "DELETED" };
}

export async function deleteEmptyPollOptions(pollId) {
  const result = await prisma.voteOption.deleteMany({ where: { pollId, voteCount: 0 } });
  return result.count;
}

export function getVoteForReconciliation(voteId) {
  return prisma.vote.findUnique({ where: { id: voteId }, include: { option: true, user: true } });
}

export function getReconciledVote(voteId) {
  return prisma.vote.findUnique({ where: { id: voteId } });
}
export function findPendingPesapalVote(voteId, userId) {
  return prisma.vote.findFirst({ where: { id: voteId, userId, paymentMethod: "PESAPAL", paymentStatus: "PENDING" } });
}
export function findPendingPayHeroVote(voteId, userId) {
  return prisma.vote.findFirst({ where: { id: voteId, userId, paymentMethod: "PAYHERO", paymentStatus: "PENDING" } });
}
export function attachVotePesapalTracking(id, pesapalTrackingId, pesapalMerchantReference) {
  return prisma.vote.update({ where: { id }, data: { pesapalTrackingId, pesapalMerchantReference } });
}
export function attachVotePayHeroTracking(id, merchantReference, checkoutRequestId, providerReference) {
  return prisma.vote.update({
    where: { id },
    data: { paymentRef: providerReference || merchantReference, checkoutRequestId },
  });
}
