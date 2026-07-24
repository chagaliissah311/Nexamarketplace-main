import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export async function getAdminContributorStats() {
  const [applications, profiles, contributions, downloads] = await Promise.all([
    prisma.contributorApplication.count(),
    prisma.contributorProfile.count({ where: { verified: true } }),
    prisma.contribution.count({ where: { status: "APPROVED" } }),
    prisma.contributionDownload.count(),
  ]);

  const pendingApplications = await prisma.contributorApplication.count({ where: { status: "PENDING" } });
  const flaggedContributions = await prisma.contribution.count({ where: { status: "FLAGGED" } });
  const totalEarnings = await prisma.contributorProfile.aggregate({
    _sum: { totalEarnings: true },
  });

  return {
    totalApplications: applications,
    pendingApplications,
    verifiedProfiles: profiles,
    approvedContributions: contributions,
    totalDownloads: downloads,
    flaggedContributions,
    totalEarnings: totalEarnings._sum.totalEarnings || 0,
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
