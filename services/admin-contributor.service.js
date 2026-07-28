import prisma from "@/lib/prisma";

async function safelyCount(model, args = {}) {
  if (!model || typeof model.count !== "function") return 0;

  try {
    return await model.count(args);
  } catch (error) {
    return 0;
  }
}

async function safelyAggregate(model, args = {}) {
  if (!model || typeof model.aggregate !== "function") return { _sum: { totalEarnings: 0 } };

  try {
    return await model.aggregate(args);
  } catch (error) {
    return { _sum: { totalEarnings: 0 } };
  }
}

export async function getAdminContributorStats() {
  const [applications, profiles, contributions, downloads] = await Promise.all([
    safelyCount(prisma?.contributorApplication),
    safelyCount(prisma?.contributorProfile, { where: { verified: true } }),
    safelyCount(prisma?.contribution, { where: { status: "APPROVED" } }),
    safelyCount(prisma?.contributionDownload),
  ]);

  const [pendingApplications, flaggedContributions, totalEarningsResult] = await Promise.all([
    safelyCount(prisma?.contributorApplication, { where: { status: "PENDING" } }),
    safelyCount(prisma?.contribution, { where: { status: "FLAGGED" } }),
    safelyAggregate(prisma?.contributorProfile, { _sum: { totalEarnings: true } }),
  ]);

  return {
    totalApplications: applications,
    pendingApplications,
    verifiedProfiles: profiles,
    approvedContributions: contributions,
    totalDownloads: downloads,
    flaggedContributions,
    totalEarnings: totalEarningsResult?._sum?.totalEarnings || 0,
  };
}

export async function getContributorDownloads(contributorId) {
  return prisma.contributionDownload.findMany({
    where: { contribution: { contributorId } },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      contribution: { select: { title: true, courseCode: true } },
    },
  });
}

export async function getContributorLeaderboard() {
  const profiles = await prisma.contributorProfile.findMany({
    where: { verified: true },
    orderBy: { totalDownloads: { _desc: true } },
    take: 20,
    include: {
      user: { select: { name: true, image: true } },
      contributions: {
        where: { status: "APPROVED" },
        select: { id: true, title: true, downloads: true },
      },
    },
  });

  return profiles.map((profile) => ({
    ...profile,
    contributionCount: profile.contributions.length,
  }));
}
