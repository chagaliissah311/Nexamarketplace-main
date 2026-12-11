import { randomBytes } from "node:crypto";
import prisma from "@/lib/prisma";

const PAGE_SIZE = 25;
const MAX_PAGE = 100_000;
const MAX_EXPORT_ROWS = 5_000;

function toMajorUnits(minorUnits) {
  const value = BigInt(minorUnits || 0);
  const absoluteValue = value < 0n ? -value : value;
  const major = absoluteValue / 100n;
  const minor = String(absoluteValue % 100n).padStart(2, "0");
  return `${value < 0n ? "-" : ""}${major}.${minor}`;
}

function normalizePage(value) {
  return Math.min(Math.max(Number(value) || 1, 1), MAX_PAGE);
}

function safeCsvCell(value) {
  let text = String(value ?? "");
  if (/^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

function makeCsv(rows, columns) {
  return [
    columns.map((column) => safeCsvCell(column.label)).join(","),
    ...rows.map((row) => columns.map((column) => safeCsvCell(column.value(row))).join(",")),
  ].join("\r\n");
}

async function getCommissionRollups({ ambassadorId, eventId, status, startDate, endDate }) {
  return prisma.$queryRaw`
    WITH adjustment_totals AS (
      SELECT
        "commissionId",
        SUM("ticketCountDelta") AS "ticketCountDelta",
        SUM("commissionAmountDelta") AS "commissionAmountDelta"
      FROM "CommissionAdjustment"
      GROUP BY "commissionId"
    ),
    adjusted_commissions AS (
      SELECT
        commission."ambassadorId",
        commission."eventId",
        commission."status",
        commission."createdAt",
        commission."ticketCount" + COALESCE(adjustment."ticketCountDelta", 0) AS "ticketCount",
        commission."commissionAmount" + COALESCE(adjustment."commissionAmountDelta", 0) AS "commissionAmount"
      FROM "Commission" commission
      LEFT JOIN adjustment_totals adjustment ON adjustment."commissionId" = commission."id"
      WHERE (${ambassadorId ?? null}::text IS NULL OR commission."ambassadorId" = ${ambassadorId ?? null})
        AND (${eventId ?? null}::text IS NULL OR commission."eventId" = ${eventId ?? null})
        AND (${status ?? null}::"CommissionStatus" IS NULL OR commission."status" = ${status ?? null}::"CommissionStatus")
        AND (${startDate ?? null}::timestamp IS NULL OR commission."createdAt" >= ${startDate ?? null}::timestamp)
        AND (${endDate ?? null}::timestamp IS NULL OR commission."createdAt" < ${endDate ?? null}::timestamp)
    )
    SELECT
      adjusted."ambassadorId",
      ambassador."displayName" AS "ambassadorName",
      ambassador."referralCode",
      adjusted."eventId",
      event."title" AS "eventTitle",
      adjusted."status",
      COUNT(*)::int AS "orderCount",
      GREATEST(SUM(adjusted."ticketCount"), 0)::int AS "ticketCount",
      SUM(adjusted."commissionAmount")::text AS "commissionAmountMinor"
    FROM adjusted_commissions adjusted
    JOIN "Event" event ON event."id" = adjusted."eventId"
    JOIN "Ambassador" ambassador ON ambassador."id" = adjusted."ambassadorId"
    GROUP BY adjusted."ambassadorId", ambassador."displayName", ambassador."referralCode",
      adjusted."eventId", event."title", adjusted."status"
    ORDER BY event."title", ambassador."displayName", adjusted."status"
  `;
}

function eligibleAmbassadorEventWhere(eventIds) {
  return {
    ...(eventIds ? { id: { in: eventIds } } : {}),
    status: "PUBLISHED",
    ticketingEnabled: true,
    storeId: { not: null },
    organizerName: { not: null },
    startsAt: { gte: new Date() },
    store: { is: { isActive: true, status: "approved" } },
  };
}

async function getApplicantEvents() {
  return prisma.event.findMany({
    where: eligibleAmbassadorEventWhere(),
    select: { id: true, title: true, slug: true, startsAt: true, venue: true },
    orderBy: { startsAt: "asc" },
  });
}

export async function getOrganizerAmbassadorEvents(userId) {
  return prisma.event.findMany({
    where: { status: { not: "DELETED" }, store: { is: { userId } } },
    select: { id: true, title: true, slug: true, startsAt: true, status: true },
    orderBy: { startsAt: "desc" },
    take: 100,
  });
}

async function createApplicationCode(tx) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const referralCode = `AMB_${randomBytes(8).toString("hex").toUpperCase()}`;
    const existing = await tx.ambassador.findUnique({ where: { referralCode }, select: { id: true } });
    if (!existing) return referralCode;
  }
  throw new Error("AMBASSADOR_CODE_GENERATION_FAILED");
}

export async function applyForAmbassador(userId, { displayName, eventIds = [] }) {
  const existing = await prisma.ambassador.findUnique({ where: { userId }, select: { id: true } });
  if (existing) throw new Error("AMBASSADOR_APPLICATION_EXISTS");
  const events = eventIds.length
    ? await prisma.event.findMany({
      where: eligibleAmbassadorEventWhere(eventIds),
      select: { id: true },
    })
    : [];
  if (events.length !== new Set(eventIds).size) throw new Error("INVALID_EVENT_SELECTION");

  return prisma.$transaction(async (tx) => {
    const referralCode = await createApplicationCode(tx);
    const ambassador = await tx.ambassador.create({
      data: { userId, displayName, referralCode, status: "PENDING" },
      select: { id: true, displayName: true, referralCode: true, status: true, createdAt: true },
    });
    if (events.length) {
      await tx.eventAmbassador.createMany({
        data: events.map(({ id: eventId }) => ({ ambassadorId: ambassador.id, eventId, status: "PENDING" })),
        skipDuplicates: true,
      });
    }
    await tx.ambassadorAuditLog.create({
      data: {
        ambassadorId: ambassador.id,
        actorId: userId,
        action: "AMBASSADOR_APPLIED",
        details: { requestedEventIds: events.map(({ id }) => id) },
      },
    });
    return ambassador;
  });
}

export async function requestAmbassadorEventAssignments(userId, eventIds = []) {
  const ambassador = await prisma.ambassador.findUnique({
    where: { userId },
    select: { id: true, status: true },
  });
  if (!ambassador) throw new Error("AMBASSADOR_NOT_FOUND");
  if (ambassador.status !== "ACTIVE") throw new Error("AMBASSADOR_NOT_ACTIVE");
  const events = eventIds.length
    ? await prisma.event.findMany({
      where: eligibleAmbassadorEventWhere(eventIds),
      select: { id: true },
    })
    : [];
  if (events.length !== new Set(eventIds).size) throw new Error("INVALID_EVENT_SELECTION");
  return prisma.$transaction(async (tx) => {
    const existing = events.length
      ? await tx.eventAmbassador.findMany({
        where: { ambassadorId: ambassador.id, eventId: { in: events.map(({ id }) => id) } },
        select: { eventId: true },
      })
      : [];
    const existingIds = new Set(existing.map(({ eventId }) => eventId));
    const requestedIds = events.map(({ id }) => id).filter((id) => !existingIds.has(id));
    if (requestedIds.length) {
      await tx.eventAmbassador.createMany({
        data: requestedIds.map((eventId) => ({ ambassadorId: ambassador.id, eventId, status: "PENDING" })),
        skipDuplicates: true,
      });
      await tx.ambassadorAuditLog.create({
        data: {
          ambassadorId: ambassador.id,
          actorId: userId,
          action: "EVENT_AMBASSADOR_REQUESTED",
          details: { requestedEventIds: requestedIds },
        },
      });
    }
    return { requestedEventIds: requestedIds };
  });
}

export async function hasAmbassadorApplication(userId) {
  const application = await prisma.ambassador.findUnique({
    where: { userId },
    select: { id: true },
  });
  return Boolean(application);
}

export async function getAmbassadorDashboard(userId, pageValue = 1) {
  const page = normalizePage(pageValue);
  const [profile, applicantEvents] = await Promise.all([
    prisma.ambassador.findUnique({
      where: { userId },
      select: {
        id: true,
        displayName: true,
        referralCode: true,
        promoCode: true,
        status: true,
        commissionRate: true,
        createdAt: true,
        eventAssignments: {
          orderBy: { createdAt: "desc" },
          take: 100,
          select: {
            id: true,
            status: true,
            commissionRate: true,
            event: { select: { id: true, title: true, slug: true, startsAt: true, endsAt: true } },
          },
        },
      },
    }),
    getApplicantEvents(),
  ]);
  if (!profile) return { profile: null, applicantEvents };

  const [clicks, rollups, commissions, totalCommissions] = await Promise.all([
    prisma.referralClick.groupBy({
      by: ["eventId"],
      where: { ambassadorId: profile.id },
      _count: { _all: true },
    }),
    getCommissionRollups({ ambassadorId: profile.id }),
    prisma.commission.findMany({
      where: { ambassadorId: profile.id },
      include: {
        event: { select: { id: true, title: true, slug: true, startsAt: true, endsAt: true } },
        adjustments: { select: { ticketCountDelta: true, commissionAmountDelta: true } },
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE + 1,
    }),
    prisma.commission.count({ where: { ambassadorId: profile.id } }),
  ]);
  const pageRows = commissions.slice(0, PAGE_SIZE);
  const rollupSummary = rollups.reduce((summary, item) => {
    const amount = BigInt(item.commissionAmountMinor || 0);
    const tickets = Number(item.ticketCount || 0);
    summary.ticketsSold += tickets;
    summary.earnings[item.status] = (summary.earnings[item.status] || 0n) + amount;
    return summary;
  }, { ticketsSold: 0, earnings: {} });
  const clickCounts = Object.fromEntries(clicks.map(({ eventId, _count }) => [eventId, _count._all]));
  const perEvent = new Map();
  for (const item of rollups) {
    const entry = perEvent.get(item.eventId) || {
      eventId: item.eventId,
      title: item.eventTitle,
      ticketsSold: 0,
      orderCount: 0,
      earnings: {},
    };
    entry.ticketsSold += Number(item.ticketCount || 0);
    entry.orderCount += Number(item.orderCount || 0);
    entry.earnings[item.status] = toMajorUnits(item.commissionAmountMinor || 0);
    perEvent.set(item.eventId, entry);
  }
  const safeCommissions = pageRows.map((commission) => {
    const ticketCount = commission.ticketCount + commission.adjustments.reduce((sum, item) => sum + item.ticketCountDelta, 0);
    const amount = BigInt(commission.commissionAmount) +
      commission.adjustments.reduce((sum, item) => sum + BigInt(item.commissionAmountDelta), 0n);
    return {
      id: commission.id,
      event: commission.event,
      ticketCount: Math.max(0, ticketCount),
      amount: toMajorUnits(amount),
      status: commission.status,
      createdAt: commission.createdAt,
      paidAt: commission.paidAt,
      paidReference: commission.paidReference,
    };
  });
  return {
    profile: {
      ...profile,
      commissionRate: Number(profile.commissionRate),
      eventAssignments: profile.eventAssignments.map((assignment) => ({
        ...assignment,
        commissionRate: assignment.commissionRate == null ? null : Number(assignment.commissionRate),
        clicks: clickCounts[assignment.event.id] || 0,
        referralLink: `${process.env.NEXT_PUBLIC_BASE_URL || "https://nexaafriqa.com"}/events/${encodeURIComponent(assignment.event.slug)}?ref=${encodeURIComponent(profile.referralCode)}`,
      })),
    },
    summary: {
      clicks: clicks.reduce((sum, item) => sum + item._count._all, 0),
      ticketsSold: rollupSummary.ticketsSold,
      pending: toMajorUnits(rollupSummary.earnings.PENDING || 0n),
      approved: toMajorUnits(rollupSummary.earnings.APPROVED || 0n),
      paid: toMajorUnits(rollupSummary.earnings.PAID || 0n),
      reversed: toMajorUnits(rollupSummary.earnings.REVERSED || 0n),
    },
    perEvent: [...perEvent.values()].map((item) => ({
      ...item,
      clicks: clickCounts[item.eventId] || 0,
    })),
    commissions: {
      items: safeCommissions,
      page,
      pageSize: PAGE_SIZE,
      total: totalCommissions,
      hasMore: commissions.length > PAGE_SIZE,
    },
    applicantEvents,
  };
}

export async function getAdminAmbassadorApplications(pageValue = 1) {
  const page = normalizePage(pageValue);
  const where = { status: "PENDING" };
  const [ambassadors, total] = await Promise.all([
    prisma.ambassador.findMany({
      where,
      select: {
        id: true,
        displayName: true,
        referralCode: true,
        status: true,
        commissionRate: true,
        createdAt: true,
        eventAssignments: {
          take: 100,
          select: { id: true, status: true, event: { select: { id: true, title: true, startsAt: true } } },
        },
      },
      orderBy: { createdAt: "asc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE + 1,
    }),
    prisma.ambassador.count({ where }),
  ]);
  return {
    items: ambassadors.slice(0, PAGE_SIZE).map((item) => ({ ...item, commissionRate: Number(item.commissionRate) })),
    total,
    page,
    pageSize: PAGE_SIZE,
    hasMore: ambassadors.length > PAGE_SIZE,
  };
}

export async function getAdminAmbassadorAccounts({ page: pageValue = 1, status } = {}) {
  const page = normalizePage(pageValue);
  const where = status ? { status } : { status: { in: ["ACTIVE", "SUSPENDED"] } };
  const [accounts, total] = await Promise.all([
    prisma.ambassador.findMany({
      where,
      select: {
        id: true,
        displayName: true,
        referralCode: true,
        promoCode: true,
        status: true,
        commissionRate: true,
        createdAt: true,
        eventAssignments: {
          take: 100,
          orderBy: { createdAt: "desc" },
          select: { status: true, event: { select: { id: true, title: true } } },
        },
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE + 1,
    }),
    prisma.ambassador.count({ where }),
  ]);
  return {
    items: accounts.slice(0, PAGE_SIZE).map((account) => ({ ...account, commissionRate: Number(account.commissionRate) })),
    total,
    page,
    pageSize: PAGE_SIZE,
    hasMore: accounts.length > PAGE_SIZE,
  };
}

export async function getAdminCommissionReport({ page: pageValue = 1, status, eventId, startDate, endDate, exportCsv = false } = {}) {
  const page = normalizePage(pageValue);
  const where = {
    ...(status ? { status } : {}),
    ...(eventId ? { eventId } : {}),
    ...(startDate || endDate ? { createdAt: { ...(startDate ? { gte: startDate } : {}), ...(endDate ? { lt: endDate } : {}) } } : {}),
  };
  const take = exportCsv ? MAX_EXPORT_ROWS : PAGE_SIZE;
  const [items, total, rollups] = await Promise.all([
    prisma.commission.findMany({
      where,
      include: {
        ambassador: { select: { id: true, displayName: true, referralCode: true } },
        event: { select: { id: true, title: true } },
        adjustments: { select: { ticketCountDelta: true, commissionAmountDelta: true } },
      },
      orderBy: { createdAt: "desc" },
      ...(exportCsv ? { take } : { skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE + 1 }),
    }),
    prisma.commission.count({ where }),
    getCommissionRollups({ eventId, status, startDate, endDate }),
  ]);
  const rows = items.slice(0, take).map((commission) => {
    const amount = BigInt(commission.commissionAmount) +
      commission.adjustments.reduce((sum, item) => sum + BigInt(item.commissionAmountDelta), 0n);
    return {
      id: commission.id,
      ambassador: commission.ambassador.displayName,
      referralCode: commission.ambassador.referralCode,
      event: commission.event.title,
      ticketCount: Math.max(0, commission.ticketCount + commission.adjustments.reduce((sum, item) => sum + item.ticketCountDelta, 0)),
      amount: toMajorUnits(amount),
      status: commission.status,
      createdAt: commission.createdAt.toISOString(),
      paidAt: commission.paidAt?.toISOString() || "",
      paidReference: commission.paidReference || "",
    };
  });
  return {
    items: rows,
    total,
    page,
    pageSize: PAGE_SIZE,
    hasMore: exportCsv ? total > rows.length : items.length > PAGE_SIZE,
    summary: rollups,
    ...(exportCsv ? {
      csv: makeCsv(rows, [
        { label: "Commission ID", value: (row) => row.id },
        { label: "Ambassador", value: (row) => row.ambassador },
        { label: "Referral code", value: (row) => row.referralCode },
        { label: "Event", value: (row) => row.event },
        { label: "Tickets", value: (row) => row.ticketCount },
        { label: "Commission (KES)", value: (row) => row.amount },
        { label: "Status", value: (row) => row.status },
        { label: "Created at", value: (row) => row.createdAt },
        { label: "Paid at", value: (row) => row.paidAt },
        { label: "Payment reference", value: (row) => row.paidReference },
      ]),
    } : {}),
  };
}

export async function updateAmbassadorForAdmin({ actorId, ambassadorId, status, commissionRate }) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Ambassador" WHERE "id" = ${ambassadorId} FOR UPDATE`;
    const previous = await tx.ambassador.findUnique({
      where: { id: ambassadorId },
      select: { id: true, status: true, commissionRate: true },
    });
    if (!previous) throw new Error("AMBASSADOR_NOT_FOUND");
    const updated = await tx.ambassador.update({
      where: { id: ambassadorId },
      data: {
        ...(status ? { status } : {}),
        ...(commissionRate !== undefined ? { commissionRate } : {}),
      },
      select: { id: true, status: true, commissionRate: true },
    });
    await tx.ambassadorAuditLog.create({
      data: {
        ambassadorId,
        actorId,
        action: status ? `AMBASSADOR_${status}` : "AMBASSADOR_RATE_CHANGED",
        details: {
          previousStatus: previous.status,
          status: updated.status,
          previousRate: String(previous.commissionRate),
          commissionRate: String(updated.commissionRate),
        },
      },
    });
    return { ...updated, commissionRate: Number(updated.commissionRate) };
  });
}

export async function recordAmbassadorPayout({ actorId, commissionId, paidReference }) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Commission" WHERE "id" = ${commissionId} FOR UPDATE`;
    const commission = await tx.commission.findUnique({
      where: { id: commissionId },
      select: {
        id: true,
        ambassadorId: true,
        eventId: true,
        status: true,
        commissionAmount: true,
        adjustments: { select: { commissionAmountDelta: true } },
      },
    });
    if (!commission) throw new Error("COMMISSION_NOT_FOUND");
    if (commission.status === "PAID") throw new Error("COMMISSION_ALREADY_PAID");
    if (commission.status !== "APPROVED") throw new Error("COMMISSION_NOT_APPROVED");
    const outstanding = BigInt(commission.commissionAmount) +
      commission.adjustments.reduce((sum, adjustment) => sum + BigInt(adjustment.commissionAmountDelta), 0n);
    if (outstanding <= 0n) throw new Error("COMMISSION_NO_BALANCE");
    const updated = await tx.commission.updateMany({
      where: { id: commissionId, status: "APPROVED" },
      data: { status: "PAID", paidAt: new Date(), paidReference },
    });
    if (updated.count !== 1) throw new Error("COMMISSION_ALREADY_PAID");
    await tx.ambassadorAuditLog.create({
      data: {
        ambassadorId: commission.ambassadorId,
        eventId: commission.eventId,
        commissionId,
        actorId,
        action: "COMMISSION_PAID",
        details: { paidReference, amountMinor: outstanding.toString() },
      },
    });
    return { id: commissionId, status: "PAID", paidReference };
  });
}

export async function getOrganizerAmbassadorReport(userId, eventId, {
  page: pageValue = 1,
  status,
  startDate,
  endDate,
} = {}) {
  const event = await prisma.event.findFirst({
    where: { id: eventId, store: { is: { userId } } },
    select: {
      id: true,
      title: true,
      slug: true,
      ambassadorAssignments: {
        take: 100,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          status: true,
          commissionRate: true,
          approvedAt: true,
          ambassador: {
            select: { id: true, displayName: true, referralCode: true, status: true, promoCode: true },
          },
        },
      },
    },
  });
  if (!event) throw new Error("EVENT_FORBIDDEN");
  const page = normalizePage(pageValue);
  const where = {
    eventId,
    ...(status ? { status } : {}),
    ...(startDate || endDate ? {
      createdAt: {
        ...(startDate ? { gte: startDate } : {}),
        ...(endDate ? { lt: endDate } : {}),
      },
    } : {}),
  };
  const [rollups, commissions, total] = await Promise.all([
    getCommissionRollups({ eventId, status, startDate, endDate }),
    prisma.commission.findMany({
      where,
      select: {
        id: true,
        ambassadorId: true,
        orderId: true,
        ticketCount: true,
        commissionAmount: true,
        status: true,
        createdAt: true,
        paidAt: true,
        paidReference: true,
        ambassador: { select: { displayName: true, referralCode: true } },
        adjustments: { select: { ticketCountDelta: true, commissionAmountDelta: true } },
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE + 1,
    }),
    prisma.commission.count({ where }),
  ]);
  const summaries = new Map();
  for (const row of rollups) {
    const key = JSON.stringify([row.eventId, row.ambassadorId]);
    const summary = summaries.get(key) || {};
    summary[row.status] = {
      orderCount: Number(row.orderCount),
      ticketCount: Number(row.ticketCount),
      commissionAmount: toMajorUnits(row.commissionAmountMinor || 0),
    };
    summaries.set(key, summary);
  }
  const clickRows = await prisma.referralClick.groupBy({
    by: ["ambassadorId"],
    where: { eventId },
    _count: { _all: true },
  });
  const clicksByAmbassador = Object.fromEntries(clickRows.map((row) => [row.ambassadorId, row._count._all]));
  const commissionRows = commissions.slice(0, PAGE_SIZE).map((commission) => {
    const amount = BigInt(commission.commissionAmount) +
      commission.adjustments.reduce((sum, item) => sum + BigInt(item.commissionAmountDelta), 0n);
    return {
      id: commission.id,
      ambassadorId: commission.ambassadorId,
      ambassadorName: commission.ambassador.displayName,
      referralCode: commission.ambassador.referralCode,
      ticketCount: Math.max(0, commission.ticketCount + commission.adjustments.reduce((sum, item) => sum + item.ticketCountDelta, 0)),
      commissionAmount: toMajorUnits(amount),
      status: commission.status,
      createdAt: commission.createdAt,
      paidAt: commission.paidAt,
      paidReference: commission.paidReference,
    };
  });
  const assignments = event.ambassadorAssignments.map((assignment) => ({
    id: assignment.id,
    ambassadorId: assignment.ambassador.id,
    displayName: assignment.ambassador.displayName,
    referralCode: assignment.ambassador.referralCode,
    promoCode: assignment.ambassador.promoCode,
    ambassadorStatus: assignment.ambassador.status,
    status: assignment.status,
    commissionRate: assignment.commissionRate == null ? null : Number(assignment.commissionRate),
    approvedAt: assignment.approvedAt,
    clicks: clicksByAmbassador[assignment.ambassador.id] || 0,
    commissions: summaries.get(JSON.stringify([event.id, assignment.ambassador.id])) || {},
  }));
  return {
    event: { id: event.id, title: event.title, slug: event.slug },
    assignments,
    commissions: {
      items: commissionRows,
      page,
      pageSize: PAGE_SIZE,
      total,
      hasMore: commissions.length > PAGE_SIZE,
    },
  };
}

export async function updateOrganizerEventAmbassador({ userId, actorId, eventId, ambassadorId, status, commissionRate }) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Event" WHERE "id" = ${eventId} FOR UPDATE`;
    const event = await tx.event.findFirst({
      where: { id: eventId, store: { is: { userId } } },
      select: { id: true },
    });
    if (!event) throw new Error("EVENT_FORBIDDEN");
    await tx.$queryRaw`SELECT "id" FROM "Ambassador" WHERE "id" = ${ambassadorId} FOR UPDATE`;
    const ambassador = await tx.ambassador.findUnique({
      where: { id: ambassadorId },
      select: { id: true, status: true },
    });
    if (!ambassador) throw new Error("AMBASSADOR_NOT_FOUND");
    if (status === "ACTIVE" && ambassador.status !== "ACTIVE") throw new Error("AMBASSADOR_NOT_ACTIVE");
    await tx.$queryRaw`SELECT "id" FROM "EventAmbassador" WHERE "ambassadorId" = ${ambassadorId} AND "eventId" = ${eventId} FOR UPDATE`;
    const existing = await tx.eventAmbassador.findUnique({
      where: { ambassadorId_eventId: { ambassadorId, eventId } },
      select: { id: true, status: true, commissionRate: true },
    });
    const data = {
      status,
      ...(status === "ACTIVE" ? { approvedBy: actorId, approvedAt: new Date(), suspendedAt: null } : { suspendedAt: new Date() }),
      ...(commissionRate !== undefined ? { commissionRate } : {}),
    };
    const assignment = existing
      ? await tx.eventAmbassador.update({ where: { id: existing.id }, data })
      : await tx.eventAmbassador.create({ data: { eventId, ambassadorId, ...data } });
    await tx.ambassadorAuditLog.create({
      data: {
        ambassadorId,
        eventId,
        actorId,
        action: status === "ACTIVE" ? "EVENT_AMBASSADOR_APPROVED" : "EVENT_AMBASSADOR_SUSPENDED",
        details: {
          previousStatus: existing?.status || null,
          status,
          previousRate: existing?.commissionRate == null ? null : String(existing.commissionRate),
          commissionRate: assignment.commissionRate == null ? null : String(assignment.commissionRate),
        },
      },
    });
    return {
      ...assignment,
      commissionRate: assignment.commissionRate == null ? null : Number(assignment.commissionRate),
    };
  });
}

export async function getOrganizerCommissionExport(userId, eventId, { status, startDate, endDate } = {}) {
  const event = await prisma.event.findFirst({
    where: { id: eventId, store: { is: { userId } } },
    select: { id: true, title: true },
  });
  if (!event) throw new Error("EVENT_FORBIDDEN");
  const rollups = await getCommissionRollups({ eventId, status, startDate, endDate });
  const rows = rollups.flatMap((summary) => [{
    ambassador: summary.ambassadorName,
    referralCode: summary.referralCode,
    event: summary.eventTitle,
    status: summary.status,
    orders: Number(summary.orderCount),
    tickets: Number(summary.ticketCount),
    commission: toMajorUnits(summary.commissionAmountMinor || 0),
  }]);
  return {
    event,
    csv: makeCsv(rows, [
      { label: "Ambassador", value: (row) => row.ambassador },
      { label: "Referral code", value: (row) => row.referralCode },
      { label: "Event", value: (row) => row.event },
      { label: "Status", value: (row) => row.status },
      { label: "Orders", value: (row) => row.orders },
      { label: "Tickets", value: (row) => row.tickets },
      { label: "Commission (KES)", value: (row) => row.commission },
    ]),
  };
}
