import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminAuth'
import prisma from '@/lib/prisma'
import { sanitizeErrorMessage } from '@/lib/sanitize'

const models = {
  institution: prisma.institution,
  course: prisma.course,
  unit: prisma.courseUnit,
  document: prisma.institutionDocument,
}

function clean(value) { return typeof value === 'string' ? value.trim() : value }

export const dynamic = 'force-dynamic';

function makeSlug(value) {
  return clean(value).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

export async function POST(request) {
  const admin = await requireAdmin(request)
  if (!admin.authorized) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const { type, name, slug: suppliedSlug, description, parentId } = await request.json()
    const slug = clean(suppliedSlug) || makeSlug(name)
    if (!models[type] || !clean(name) || !slug) return NextResponse.json({ error: 'Type, name and slug are required' }, { status: 400 })

    const common = { title: clean(name), slug, description: clean(description) || null }
    const record = type === 'institution'
      ? await models.institution.create({ data: { name: clean(name), slug, description: clean(description) || null } })
      : type === 'course'
        ? await models.course.create({ data: { ...common, institutionId: parentId } })
        : type === 'unit'
          ? await models.unit.create({ data: { ...common, courseId: parentId } })
          : await models.document.create({ data: { ...common, institutionId: parentId } })
    return NextResponse.json({ record }, { status: 201 })
  } catch (error) {
    return NextResponse.json({ error: sanitizeErrorMessage(error) || 'Unable to create item' }, { status: 400 })
  }
}

export async function PATCH(request) {
  const admin = await requireAdmin(request)
  if (!admin.authorized) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const { type, id, name, slug: suppliedSlug, description } = await request.json()
    if (!models[type] || !id || !clean(name)) return NextResponse.json({ error: 'Type, id and name are required' }, { status: 400 })
    const data = type === 'institution'
      ? { name: clean(name), slug: clean(suppliedSlug) || makeSlug(name), description: clean(description) || null }
      : { title: clean(name), slug: clean(suppliedSlug) || makeSlug(name), description: clean(description) || null }
    return NextResponse.json({ record: await models[type].update({ where: { id }, data }) })
  } catch (error) {
    return NextResponse.json({ error: sanitizeErrorMessage(error) || 'Unable to update item' }, { status: 400 })
  }
}

export async function DELETE(request) {
  const admin = await requireAdmin(request)
  if (!admin.authorized) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const { type, id } = await request.json()
    if (!models[type] || !id) return NextResponse.json({ error: 'Type and id are required' }, { status: 400 })
    if (type === 'institution') {
      await prisma.$transaction([
        prisma.institutionDocument.deleteMany({ where: { institutionId: id } }),
        prisma.courseUnit.deleteMany({ where: { course: { institutionId: id } } }),
        prisma.course.deleteMany({ where: { institutionId: id } }),
        prisma.institution.delete({ where: { id } }),
      ])
    } else if (type === 'course') {
      await prisma.$transaction([
        prisma.courseUnit.deleteMany({ where: { courseId: id } }),
        prisma.course.delete({ where: { id } }),
      ])
    } else {
      await models[type].delete({ where: { id } })
    }
    return NextResponse.json({ ok: true })
  } catch (error) {
    return NextResponse.json({ error: sanitizeErrorMessage(error) || 'Unable to delete item' }, { status: 400 })
  }
}
