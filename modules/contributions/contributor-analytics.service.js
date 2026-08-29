import { findContributorDownloads, findContributorLeaderboard, readContributorAdminStats } from './contributor-analytics.repository.js'

export const getContributorDownloads = (contributorId) => findContributorDownloads(contributorId)
export async function getContributorLeaderboard() {
  return (await findContributorLeaderboard()).map((profile) => ({ ...profile, contributionCount: profile.contributions.length }))
}
export async function getAdminContributorStats() {
  const [totalApplications, pendingApplications, verifiedProfiles, approvedContributions, totalDownloads, flaggedContributions, earnings] = await readContributorAdminStats()
  return { totalApplications, pendingApplications, verifiedProfiles, approvedContributions, totalDownloads, flaggedContributions, totalEarnings: earnings._sum.totalEarnings || 0 }
}
