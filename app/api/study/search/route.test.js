import { describe, it, expect, vi } from 'vitest';
import { GET } from './route.js';

vi.mock('@/lib/prisma.js', () => ({
  default: {
    courseUnit: {
      findMany: vi.fn(async () => []),
    },
  },
}));

vi.mock('@/services/contributor.service.js', () => ({
  getContributions: vi.fn(async () => ({ items: [], page: 1, pageSize: 12, total: 0, hasMore: false })),
}));

describe('/api/study/search', () => {
  const mockRequest = (url) => {
    return {
      url: `http://localhost:3000${url}`,
      headers: new Map([['x-forwarded-for', '127.0.0.1']]),
    };
  };

  it('should handle search requests without query parameter', async () => {
    const request = mockRequest('/api/study/search');
    const response = await GET(request);

    expect(response.status).toBe(200);
    const data = await response.json();

    expect(data).toHaveProperty('items');
    expect(data).toHaveProperty('page');
    expect(data).toHaveProperty('pageSize');
    expect(data).toHaveProperty('total');
    expect(data).toHaveProperty('hasMore');
  });

  it('should handle search requests with query parameter', async () => {
    const request = mockRequest('/api/study/search?q=test');
    const response = await GET(request);

    expect(response.status).toBe(200);
    const data = await response.json();

    expect(data).toHaveProperty('items');
    expect(Array.isArray(data.items)).toBe(true);
  });

  it('should handle pagination parameters', async () => {
    const request = mockRequest('/api/study/search?q=test&page=1&pageSize=10');
    const response = await GET(request);

    expect(response.status).toBe(200);
    const data = await response.json();

    expect(data.page).toBe(1);
    expect(data.pageSize).toBe(10);
  });

  it('should handle filters', async () => {
    const request = mockRequest('/api/study/search?q=test&courseCode=BIT212&institution=UNIVERSITY');
    const response = await GET(request);

    expect(response.status).toBe(200);
    const data = await response.json();

    expect(data).toHaveProperty('items');
  });
});
