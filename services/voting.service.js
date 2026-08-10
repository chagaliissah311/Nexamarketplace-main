import prisma from "@/lib/prisma";

const UNIT_PRICE_CENTS = 1000;
const VOTE_PAYMENT_TTL_MS = 15 * 60 * 1000; // 15 minutes

function normalizeMpesaPhone(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.startsWith("254") && digits.length >= 12) return digits.slice(0, 15);
  if (digits.startsWith("0") && digits.length >= 10) return "254" + digits.slice(1);
  return digits;
}

export async function calculateVoteTotal(voteCount) {
  const qty = Math.max(1, Math.floor(Number(voteCount) || 1));
  return qty * UNIT_PRICE_CENTS;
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
    select: { id: true, pollId: true, name: true, category: true, isActive: true, isArchived: false },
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
  const poll = await prisma.poll.create({
    data: {
      title,
      description,
      category,
      status: startsAt && new Date(startsAt) > new Date() ? "DRAFT" : "OPEN",
      startsAt: startsAt ? new Date(startsAt) : null,
      endsAt: endsAt ? new Date(endsAt) : null,
      options: {
        create: optionNames.map((name, idx) => ({ name, category, imageUrl: optionImages[idx] || null })),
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
  const data = {};
  if (startsAt !== undefined) data.startsAt = startsAt ? new Date(startsAt) : null;
  if (endsAt !== undefined) data.endsAt = endsAt ? new Date(endsAt) : null;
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
  const { optionNames = [], optionImages = [], ...pollData } = data;
  const validOptions = optionNames.map((n) => String(n || "").trim()).filter(Boolean);
  return prisma.poll.update({
    where: { id },
    data: {
      ...pollData,
      options: {
        deleteMany: {},
        create: validOptions.map((name, idx) => ({
          name,
          category: pollData.category,
          imageUrl: optionImages[idx] || null,
        })),
      },
    },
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

export async function createVoteRecord(userId, optionId, voteCount, phoneNumber, paymentMethod, pollId, ipAddress, userAgent) {
  if (!optionId || typeof optionId !== "string") {
    throw new Error("optionId is required");
  }
  const qty = Math.max(1, Math.floor(Number(voteCount) || 1));
  if (qty > 1000) {
    throw new Error("Maximum 1000 votes per transaction");
  }
  const totalPrice = qty * UNIT_PRICE_CENTS;
  const option = await getOptionById(optionId);
  if (!option) {
    throw new Error("Invalid voting option");
  }

  const normalizedPhone = normalizeMpesaPhone(phoneNumber);
  if (!/^254\d{9,12}$/.test(normalizedPhone)) {
    throw new Error("Invalid phone number. Use format 2547XXXXXXXX");
  }

  const now = new Date();
  const fifteenMinutesAgo = new Date(now.getTime() - VOTE_PAYMENT_TTL_MS);

  const existingPendingVote = await prisma.vote.findFirst({
    where: {
      userId,
      optionId,
      paymentStatus: "PENDING",
      createdAt: { gte: fifteenMinutesAgo },
    },
    orderBy: { createdAt: "desc" },
  });

  if (existingPendingVote) {
    await createVoteAuditLog({
      voteId: existingPendingVote.id,
      userId,
      optionId,
      pollId: pollId || option.pollId || null,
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

  const fraudFlags = await detectVoteFraud(optionId, userId, normalizedPhone);
  const blockedFraudTypes = ["DUPLICATE_PHONE"];
  const blockingFlags = fraudFlags.filter((f) => blockedFraudTypes.includes(f.type));
  if (blockingFlags.length > 0) {
    await createVoteAuditLog({
      voteId: "pending",
      userId,
      optionId,
      pollId: pollId || option.pollId || null,
      action: "VOTE_BLOCKED_FRAUD",
      phoneNumber: normalizedPhone,
      ipAddress,
      userAgent,
      amount: totalPrice,
      voteCount: qty,
      metadata: { fraudFlags, blockedBy: blockingFlags.map((f) => f.type) },
    });
    throw new Error(`Vote blocked: ${blockingFlags.map((f) => f.type).join(", ")}`);
  }

  const paymentExpiresAt = new Date(now.getTime() + VOTE_PAYMENT_TTL_MS);
  const vote = await prisma.vote.create({
    data: {
      userId,
      optionId,
      pollId: pollId || option.pollId || null,
      voteCount: qty,
      unitPrice: UNIT_PRICE_CENTS,
      totalPrice,
      phoneNumber: normalizedPhone,
      checkoutRequestId: null,
      paymentStatus: "PENDING",
      paymentMethod: paymentMethod || "MPESA",
      paymentExpiresAt,
    },
    select: { id: true, totalPrice: true, voteCount: true, transactionId: true, paymentExpiresAt: true },
  });

  await createVoteAuditLog({
    voteId: vote.id,
    userId,
    optionId,
    pollId: pollId || option.pollId || null,
    action: "VOTE_CREATED",
    phoneNumber: normalizedPhone,
    ipAddress: ipAddress,
    userAgent,
    amount: totalPrice,
    voteCount: qty,
    metadata: { fraudFlags },
  });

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

export async function handleVotePaymentSuccess({ checkoutRequestId, mpesaReceipt, gatewayResponse = {}, callbackAmount, callbackPhone }) {
  const now = new Date();
  let vote = await prisma.vote.findFirst({
    where: { checkoutRequestId },
    include: { option: true, transaction: true },
  });
  if (!vote) {
    const normalizedPhone = String(callbackPhone || "").replace(/\D/g, "");
    const normalizedPhone254 = normalizedPhone.startsWith("254") ? normalizedPhone : normalizedPhone.replace(/^0/, "254");
    const amountCents = callbackAmount ? Math.round(Number(callbackAmount) * 100) : 0;
    const fifteenMinutesAgo = new Date(now.getTime() - 15 * 60 * 1000);
    const fallbackCandidates = await prisma.vote.findMany({
      where: {
        paymentStatus: "PENDING",
        createdAt: { gte: fifteenMinutesAgo },
        ...(amountCents > 0 ? { totalPrice: amountCents } : {}),
        ...(normalizedPhone || normalizedPhone254 ? { phoneNumber: { in: [normalizedPhone, normalizedPhone254] } } : {}),
      },
      include: { option: true, transaction: true },
      orderBy: { createdAt: "desc" },
      take: 1,
    });
    vote = fallbackCandidates[0] || null;
    if (vote) {
      await prisma.vote.update({ where: { id: vote.id }, data: { checkoutRequestId: checkoutRequestId || undefined } });
    }
  }
  if (!vote) {
    return { success: false, reason: "Vote record not found" };
  }
  if (vote.paymentStatus === "COMPLETED") {
    return { success: true, alreadyProcessed: true };
  }
  await prisma.$transaction(async (tx) => {
    await tx.vote.update({
      where: { id: vote.id },
      data: {
        paymentStatus: "COMPLETED",
        paymentRef: mpesaReceipt,
        confirmedAt: now,
      },
    });
    if (!vote.transactionId) {
      const txn = await tx.voteTransaction.create({
        data: {
          voteId: vote.id,
          gateway: "MPESA",
          amount: vote.totalPrice,
          currency: "KES",
          status: "COMPLETED",
          gatewayResponse,
          processedAt: now,
        },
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
        metadata: { mpesaReceipt, gatewayResponse },
      },
    });
  });
  return { success: true, voteCountAdded: vote.voteCount };
}

export async function handleVotePaymentFailure({ checkoutRequestId, reason }) {
  const vote = await prisma.vote.findUnique({
    where: { checkoutRequestId },
    include: { transaction: true },
  });
  if (!vote) {
    return { success: false, reason: "Vote record not found" };
  }
  await prisma.$transaction(async (tx) => {
    await tx.vote.update({
      where: { id: vote.id },
      data: { paymentStatus: "FAILED" },
    });
    if (vote.transactionId) {
      await tx.voteTransaction.update({
        where: { id: vote.transactionId },
        data: { status: "FAILED", failureReason: reason || "Payment failed" },
      });
    }
    await tx.voteAuditLog.create({
      data: {
        voteId: vote.id,
        userId: vote.userId,
        optionId: vote.optionId,
        pollId: vote.pollId,
        action: "PAYMENT_FAILED",
        paymentStatus: "FAILED",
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

export async function getNomineeAnalytics(optionId) {
  const option = await prisma.voteOption.findUnique({
    where: { id: optionId },
    select: { id: true, name: true, category: true, voteCount: true, totalRevenue: true, createdAt: true },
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
  const flags = [];
  const now = new Date();
  const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000);
  const normalizedPhone = normalizeMpesaPhone(phoneNumber);

  const recentVotes = await prisma.vote.count({
    where: { userId, createdAt: { gte: fiveMinutesAgo } },
  });
  if (recentVotes > 5) flags.push({ type: "RAPID_VOTING", detail: `${recentVotes} votes in 5 minutes` });

  const phoneVotes = await prisma.vote.count({
    where: { phoneNumber: normalizedPhone, userId: { not: userId } },
  });
  if (phoneVotes > 0) flags.push({ type: "DUPLICATE_PHONE", detail: `Phone used by ${phoneVotes} other user(s)` });

  const userOptions = await prisma.vote.findMany({
    where: { userId, optionId: { not: optionId } },
    include: { option: { select: { category: true } } },
  });
  const currentOption = await prisma.voteOption.findUnique({ where: { id: optionId }, select: { category: true } });
  const sameCategoryDifferentOption = userOptions.some((v) => v.option?.category === currentOption?.category);
  if (sameCategoryDifferentOption) flags.push({ type: "MULTI_OPTION_SAME_CATEGORY", detail: "User voted for another option in same category" });

  return flags;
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

