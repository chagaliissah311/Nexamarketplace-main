import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/adminAuth';
import { getEducationCatalogueForAdmin } from '@/modules/education';
import { sanitizeErrorMessage } from '@/lib/sanitize';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const admin = await requireAdmin(request);
    if (!admin.authorized) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const institutions = await getEducationCatalogueForAdmin();

    return NextResponse.json({ institutions }, { status: 200 });
  } catch (error) {
    return NextResponse.json({ error: sanitizeErrorMessage(error) }, { status: 500 });
  }
}
