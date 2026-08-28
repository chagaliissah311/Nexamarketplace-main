import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockAuth = vi.fn();
const mockCheckRateLimit = vi.fn();
const mockGetContributions = vi.fn();
const mockContributorProfileFindMany = vi.fn();

vi.mock('@clerk/nextjs/server', () => ({
  auth: mockAuth,
}));

vi.mock('@/lib/redisRateLimiter', () => ({
  checkRateLimit: mockCheckRateLimit,
}));

vi.mock('@/modules/contributions/index.js', () => ({
  createContribution: vi.fn(),
  getContributions: mockGetContributions,
}));

vi.mock('@/lib/prisma', () => ({
  default: {
    contributorProfile: {
      findMany: mockContributorProfileFindMany,
    },
  },
}));

vi.mock('@/lib/logger', () => ({
  default: {
    child: () => ({
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    }),
  },
}));

vi.mock('@/lib/sanitize', () => ({
  sanitizeErrorMessage: (error) => error?.message || 'Internal Server Error',
}));

const { GET } = await import('./route.js');

describe('/api/contributor/contributions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuth.mockResolvedValue({ userId: 'user_123' });
    mockCheckRateLimit.mockResolvedValue({ allowed: true });
    mockGetContributions.mockResolvedValue({
      items: [{ id: 'c1', contributorId: 'user_123', title: 'Test resource' }],
      page: 1,
      pageSize: 24,
      total: 1,
      hasMore: false,
      totalPages: 1,
    });
    mockContributorProfileFindMany.mockResolvedValue([]);
  });

  it('returns a successful contribution list for an authenticated contributor', async () => {
    const request = {
      url: 'http://localhost:3000/api/contributor/contributions',
      headers: {
        get: (name) => (name === 'x-forwarded-for' ? '127.0.0.1' : null),
      },
    };

    const response = await GET(request);

    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload.items).toHaveLength(1);
    expect(payload.items[0].id).toBe('c1');
  });
});
