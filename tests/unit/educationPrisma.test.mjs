import { beforeEach, describe, expect, it, vi } from 'vitest';

const prismaMock = vi.hoisted(() => ({
  institution: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
  },
  course: {
    findFirst: vi.fn(),
    findMany: vi.fn(),
  },
  courseUnit: {
    findFirst: vi.fn(),
    findMany: vi.fn(),
  },
  institutionDocument: {
    findFirst: vi.fn(),
    findMany: vi.fn(),
  },
}));

vi.mock('@/lib/prisma', () => ({
  default: prismaMock,
}));

import { getInstitutionCourseBySlug, getInstitutionCourseParams } from '@/lib/educationPrisma';

describe('education Prisma helpers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns an empty params list when the database is unavailable during build', async () => {
    prismaMock.course.findMany.mockRejectedValueOnce(new Error('ECONNREFUSED'));

    await expect(getInstitutionCourseParams()).resolves.toEqual([]);
  });

  it('returns null when the course lookup fails because the database is unavailable', async () => {
    prismaMock.course.findFirst.mockRejectedValueOnce(new Error('ECONNREFUSED'));

    await expect(getInstitutionCourseBySlug('sample-institution', 'sample-course')).resolves.toBeNull();
  });
});
