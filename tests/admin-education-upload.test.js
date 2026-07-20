import { beforeEach, describe, expect, it, vi } from 'vitest';

const requireAdminMock = vi.hoisted(() => vi.fn());
const checkRateLimitMock = vi.hoisted(() => vi.fn());
const imagekitUploadMock = vi.hoisted(() => vi.fn());
const imagekitUrlMock = vi.hoisted(() => vi.fn());
const courseUnitUpdateMock = vi.hoisted(() => vi.fn());

vi.mock('next/server', () => ({
  NextResponse: {
    json: (body, init = {}) => new Response(JSON.stringify(body), {
      status: init.status || 200,
      headers: { 'content-type': 'application/json' },
    }),
  },
}));

vi.mock('@/lib/adminAuth', () => ({
  requireAdmin: requireAdminMock,
}));

vi.mock('@/lib/redisRateLimiter', () => ({
  checkRateLimit: checkRateLimitMock,
}));

vi.mock('@/configs/imageKit', () => ({
  default: {
    upload: imagekitUploadMock,
    url: imagekitUrlMock,
  },
}));

vi.mock('@/lib/prisma', () => ({
  default: {
    courseUnit: {
      update: courseUnitUpdateMock,
    },
  },
}));

import { POST } from '../app/api/admin/education/route';

describe('admin education unit PDF upload', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireAdminMock.mockResolvedValue({ authorized: true, userId: 'admin-1' });
    checkRateLimitMock.mockResolvedValue({ allowed: true, resetAt: Date.now() + 60_000 });
    imagekitUploadMock.mockResolvedValue({ filePath: '/education/units/test.pdf' });
    imagekitUrlMock.mockReturnValue('https://example.com/education/units/test.pdf');
    courseUnitUpdateMock.mockResolvedValue({ id: 'unit-1', pdfUrl: 'https://example.com/education/units/test.pdf' });
  });

  it('uploads a PDF and saves it to the selected course unit', async () => {
    const file = new File(['pdf-bytes'], 'unit.pdf', { type: 'application/pdf' });
    const formData = new FormData();
    formData.append('unitId', 'unit-1');
    formData.append('unitPdf', file);

    const request = {
      headers: new Headers({ 'content-type': 'multipart/form-data; boundary=abc' }),
      formData: async () => formData,
    };

    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(imagekitUploadMock).toHaveBeenCalled();
    expect(courseUnitUpdateMock).toHaveBeenCalledWith({
      where: { id: 'unit-1' },
      data: { pdfUrl: 'https://example.com/education/units/test.pdf' },
    });
    expect(body.unit?.pdfUrl).toBe('https://example.com/education/units/test.pdf');
  });
});
