import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminAuth'
import { createCatalogueItem, removeCatalogueItem, updateCatalogueItem } from '@/modules/education'
import { sanitizeErrorMessage } from '@/lib/sanitize'

export const dynamic = 'force-dynamic';

export async function POST(request) {
  const admin = await requireAdmin(request)
  if (!admin.authorized) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const record = await createCatalogueItem(await request.json())
    return NextResponse.json({ record }, { status: 201 })
  } catch (error) {
    return NextResponse.json({ error: sanitizeErrorMessage(error) || 'Unable to create item' }, { status: 400 })
  }
}

export async function PATCH(request) {
  const admin = await requireAdmin(request)
  if (!admin.authorized) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    return NextResponse.json({ record: await updateCatalogueItem(await request.json()) })
  } catch (error) {
    return NextResponse.json({ error: sanitizeErrorMessage(error) || 'Unable to update item' }, { status: 400 })
  }
}

export async function DELETE(request) {
  const admin = await requireAdmin(request)
  if (!admin.authorized) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const { type, id } = await request.json()
    await removeCatalogueItem(type, id)
    return NextResponse.json({ ok: true })
  } catch (error) {
    return NextResponse.json({ error: sanitizeErrorMessage(error) || 'Unable to delete item' }, { status: 400 })
  }
}
