import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/adminAuth';
import prisma from '@/lib/prisma';
import { sanitizeErrorMessage } from '@/lib/sanitize';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const admin = await requireAdmin(request);
    if (!admin.authorized) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const institutions = await prisma.institution.findMany({
      orderBy: { name: 'asc' },
      include: {
        courses: {
          orderBy: { title: 'asc' },
          include: {
            units: {
              orderBy: { title: 'asc' },
              select: { id: true, title: true, pdfUrl: true },
            },
          },
        },
        documents: {
          orderBy: { title: 'asc' },
          select: { id: true, title: true, slug: true, description: true, pdfUrl: true },
        },
      },
    });

    return NextResponse.json({ institutions }, { status: 200 });
  } catch (error) {
    return NextResponse.json({ error: sanitizeErrorMessage(error) }, { status: 500 });
  }
}
