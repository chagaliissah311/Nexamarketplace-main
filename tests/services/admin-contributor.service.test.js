import { beforeEach, describe, expect, it, vi } from 'vitest'

const prismaMock = vi.hoisted(() => ({
  contributorApplication: {
    count: vi.fn().mockResolvedValue(3),
  },
  contributorProfile: {
    count: vi.fn().mockResolvedValue(2),
    aggregate: vi.fn().mockResolvedValue({ _sum: { totalEarnings: 1250 } }),
  },
  contribution: {
    count: vi.fn().mockResolvedValue(7),
  },
  contributionDownload: {
    count: vi.fn().mockResolvedValue(11),
  },
}))

vi.mock('@/lib/prisma', () => ({
  default: prismaMock,
}))

import { getAdminContributorStats } from '@/services/admin-contributor.service'

describe('getAdminContributorStats', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    prismaMock.contributorApplication = { count: vi.fn().mockResolvedValue(3) }
    prismaMock.contributorProfile = {
      count: vi.fn().mockResolvedValue(2),
      aggregate: vi.fn().mockResolvedValue({ _sum: { totalEarnings: 1250 } }),
    }
    prismaMock.contribution = { count: vi.fn().mockResolvedValue(7) }
    prismaMock.contributionDownload = { count: vi.fn().mockResolvedValue(11) }
  })

  it('returns safe zeroed stats when contributor-related Prisma models are unavailable', async () => {
    prismaMock.contributorApplication = undefined
    prismaMock.contributorProfile = undefined
    prismaMock.contribution = undefined
    prismaMock.contributionDownload = undefined

    const stats = await getAdminContributorStats()

    expect(stats).toEqual({
      totalApplications: 0,
      pendingApplications: 0,
      verifiedProfiles: 0,
      approvedContributions: 0,
      totalDownloads: 0,
      flaggedContributions: 0,
      totalEarnings: 0,
    })
  })
})
