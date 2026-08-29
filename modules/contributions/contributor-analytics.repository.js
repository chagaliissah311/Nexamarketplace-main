import prisma from '@/lib/prisma'

async function safelyCount(model, args = {}) {
  if (!model || typeof model.count !== 'function') return 0

  try {
    return await model.count(args)
  } catch {
    return 0
  }
}

async function safelyAggregate(model, args = {}) {
  if (!model || typeof model.aggregate !== 'function') {
    return { _sum: { totalEarnings: 0 } }
  }

  try {
    return await model.aggregate(args)
  } catch {
    return { _sum: { totalEarnings: 0 } }
  }
}

export function findContributorDownloads(contributorId) {
  return prisma.contributionDownload.findMany({
    where: { contribution: { contributorId } }, orderBy: { createdAt: 'desc' }, take: 100,
    include: { contribution: { select: { title: true, courseCode: true } } },
  })
}

export function findContributorLeaderboard() {
  return prisma.contributorProfile.findMany({
    where: { verified: true }, orderBy: { totalDownloads: { _desc: true } }, take: 20,
    include: { user: { select: { name: true, image: true } }, contributions: { where: { status: 'APPROVED' }, select: { id: true, title: true, downloads: true } } },
  })
}

export function readContributorAdminStats() {
  return Promise.all([
    safelyCount(prisma?.contributorApplication),
    safelyCount(prisma?.contributorApplication, { where: { status: 'PENDING' } }),
    safelyCount(prisma?.contributorProfile, { where: { verified: true } }),
    safelyCount(prisma?.contribution, { where: { status: 'APPROVED' } }),
    safelyCount(prisma?.contributionDownload),
    safelyCount(prisma?.contribution, { where: { status: 'FLAGGED' } }),
    safelyAggregate(prisma?.contributorProfile, { _sum: { totalEarnings: true } }),
  ])
}
