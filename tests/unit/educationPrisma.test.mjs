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

import { getInstitutionBySlug, getInstitutionCourseBySlug, getInstitutionCourseParams } from '@/lib/educationPrisma';

describe('education Prisma helpers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns static course params when the database is unavailable during build', async () => {
    prismaMock.course.findMany.mockRejectedValueOnce(new Error('ECONNREFUSED'));

    await expect(getInstitutionCourseParams()).resolves.toContainEqual({
      slug: 'university-of-eldoret',
      course: 'agriculture-and-biotechnology',
    });
  });

  it('returns static course data for University of Eldoret when the database is unavailable', async () => {
    prismaMock.institution.findUnique.mockRejectedValueOnce(new Error('ECONNREFUSED'));

    await expect(getInstitutionBySlug('university-of-eldoret')).resolves.toMatchObject({
      slug: 'university-of-eldoret',
      name: 'University of Eldoret',
      courses: expect.arrayContaining([
        expect.objectContaining({ slug: 'agriculture-and-biotechnology' }),
      ]),
    });
  });

  it('returns a static course lookup result when the database is unavailable', async () => {
    prismaMock.institution.findUnique.mockRejectedValueOnce(new Error('ECONNREFUSED'));

    await expect(getInstitutionCourseBySlug('university-of-eldoret', 'agriculture-and-biotechnology')).resolves.toMatchObject({
      slug: 'agriculture-and-biotechnology',
      title: 'Agriculture and Biotechnology',
    });
  });
});
