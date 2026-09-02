// Education read repository. Consumers import through modules/education/index.js.
import prisma from '@/lib/prisma'
import {
  getInstitutionSlugs as getStaticInstitutionSlugs,
  getInstitutionBySlug as getStaticInstitutionBySlug,
  getInstitutionCourseBySlug as getStaticInstitutionCourseBySlug,
  getInstitutionCourseUnitBySlug as getStaticInstitutionCourseUnitBySlug,
  getInstitutionDocumentBySlug as getStaticInstitutionDocumentBySlug,
  getInstitutionCourseParams as getStaticInstitutionCourseParams,
  getInstitutionCourseUnitParams as getStaticInstitutionCourseUnitParams,
  getInstitutionDocumentParams as getStaticInstitutionDocumentParams,
} from '@/lib/educationInstitutions'

const institutionSelect = {
  id: true,
  slug: true,
  name: true,
  description: true,
  courses: {
    orderBy: { title: 'asc' },
    include: { units: { orderBy: { title: 'asc' } } },
  },
  documents: { orderBy: { title: 'asc' } },
}

const contributorSlug = (id) => `contribution-${id}`

async function contributorDocuments(institutionName) {
  try {
    const contributions = await prisma.contribution.findMany({
      where: { status: 'APPROVED', isArchived: false, institution: { equals: institutionName, mode: 'insensitive' } },
      select: { id: true, title: true, description: true, courseCode: true, courseName: true, semester: true, year: true, fileUrl: true },
      orderBy: { createdAt: 'desc' },
    })
    return contributions.map((item) => ({
      id: item.id,
      slug: contributorSlug(item.id),
      title: item.title,
      description: [item.description, [item.courseCode, item.courseName].filter(Boolean).join(' — '), [item.semester, item.year].filter(Boolean).join(', ')].filter(Boolean).join('\n\n'),
      pdfUrl: item.fileUrl,
      source: 'contributor',
    }))
  } catch {
    return []
  }
}

async function hydrateInstitution(institution) {
  if (!institution) return null
  return { ...institution, documents: [...institution.documents, ...(await contributorDocuments(institution.name))] }
}

export async function getInstitutionSlugs() {
  try {
    return (await prisma.institution.findMany({ select: { slug: true } })).map(({ slug }) => ({ slug }))
  } catch {
    return getStaticInstitutionSlugs()
  }
}

export async function getEducationInstitutions() {
  try {
    const institutions = await prisma.institution.findMany({
      select: { id: true, slug: true, name: true, description: true },
      orderBy: { name: 'asc' },
    });
    return institutions.length ? institutions : getStaticEducationInstitutions();
  } catch {
    return getStaticEducationInstitutions();
  }
}

function getStaticEducationInstitutions() {
  return getStaticInstitutionSlugs()
    .map(({ slug }) => getStaticInstitutionBySlug(slug))
    .filter(Boolean);
}

export async function getInstitutionBySlug(slug) {
  try {
    const institution = await prisma.institution.findUnique({ where: { slug }, select: institutionSelect })
    if (institution) {
      const staticInstitution = getStaticInstitutionBySlug(slug)
      if ((!institution.courses || institution.courses.length === 0) && staticInstitution?.courses?.length) {
        return { ...institution, courses: staticInstitution.courses }
      }
      return hydrateInstitution(institution)
    }
  } catch {}
  return getStaticInstitutionBySlug(slug)
}

export async function getInstitutionCourseBySlug(slug, courseSlug) {
  try {
    const course = await prisma.course.findFirst({
      where: { slug: courseSlug, institution: { slug } },
      include: { units: { orderBy: { title: 'asc' } } },
    })
    if (course) return course
  } catch {}
  return getStaticInstitutionCourseBySlug(slug, courseSlug)
}

export async function getInstitutionCourseUnitBySlug(slug, courseSlug, unitSlug) {
  try {
    const unit = await prisma.courseUnit.findFirst({ where: { slug: unitSlug, course: { slug: courseSlug, institution: { slug } } } })
    if (unit) return unit
  } catch {}
  return getStaticInstitutionCourseUnitBySlug(slug, courseSlug, unitSlug)
}

export async function getInstitutionDocumentBySlug(slug, docSlug) {
  try {
    const institution = await prisma.institution.findUnique({ where: { slug }, select: { id: true, slug: true, name: true } })
    if (institution) {
      if (docSlug.startsWith('contribution-')) {
        const item = await prisma.contribution.findFirst({
          where: { id: docSlug.slice('contribution-'.length), status: 'APPROVED', isArchived: false, institution: { equals: institution.name, mode: 'insensitive' } },
        })
        if (item) return { ...item, slug: contributorSlug(item.id), pdfUrl: item.fileUrl, institution, source: 'contributor' }
        return null
      }

      const document = await prisma.institutionDocument.findFirst({ where: { slug: docSlug, institutionId: institution.id } })
      if (document) return { ...document, institution }
      return null
    }
  } catch {}

  const staticDoc = getStaticInstitutionDocumentBySlug(slug, docSlug)
  if (!staticDoc) return null
  const staticInstitution = getStaticInstitutionBySlug(slug)
  return { ...staticDoc, institution: { name: staticInstitution?.name, slug: staticInstitution?.slug } }
}

export async function getInstitutionCourseParams() {
  try {
    const courses = await prisma.course.findMany({ select: { slug: true, institution: { select: { slug: true } } } })
    return courses.map((course) => ({ slug: course.institution.slug, course: course.slug }))
  } catch {
    return getStaticInstitutionCourseParams()
  }
}

export async function getInstitutionCourseUnitParams() {
  try {
    const units = await prisma.courseUnit.findMany({ select: { slug: true, course: { select: { slug: true, institution: { select: { slug: true } } } } } })
    return units.map((unit) => ({ slug: unit.course.institution.slug, course: unit.course.slug, unit: unit.slug }))
  } catch {
    return getStaticInstitutionCourseUnitParams()
  }
}

export async function getInstitutionDocumentParams() {
  try {
    const [documents, institutions, contributions] = await Promise.all([
      prisma.institutionDocument.findMany({ select: { slug: true, institution: { select: { slug: true } } } }),
      prisma.institution.findMany({ select: { slug: true, name: true } }),
      prisma.contribution.findMany({ where: { status: 'APPROVED', isArchived: false, institution: { not: null } }, select: { id: true, institution: true } }),
    ])
    const linked = contributions.flatMap((item) => {
      const institution = institutions.find((entry) => entry.name.toLowerCase() === item.institution.toLowerCase())
      return institution ? [{ slug: institution.slug, doc: contributorSlug(item.id) }] : []
    })
    return [...documents.map((item) => ({ slug: item.institution.slug, doc: item.slug })), ...linked]
  } catch {
    return getStaticInstitutionDocumentParams()
  }
}

export function createEducationRecord(type, data) {
  if (type === 'institution') return prisma.institution.create({ data })
  if (type === 'course') return prisma.course.create({ data })
  if (type === 'unit') return prisma.courseUnit.create({ data })
  return prisma.institutionDocument.create({ data })
}

export function updateEducationRecord(type, id, data) {
  if (type === 'institution') return prisma.institution.update({ where: { id }, data })
  if (type === 'course') return prisma.course.update({ where: { id }, data })
  if (type === 'unit') return prisma.courseUnit.update({ where: { id }, data })
  return prisma.institutionDocument.update({ where: { id }, data })
}

export function deleteEducationRecord(type, id) {
  if (type === 'institution') return prisma.$transaction([
    prisma.institutionDocument.deleteMany({ where: { institutionId: id } }),
    prisma.courseUnit.deleteMany({ where: { course: { institutionId: id } } }),
    prisma.course.deleteMany({ where: { institutionId: id } }),
    prisma.institution.delete({ where: { id } }),
  ])
  if (type === 'course') return prisma.$transaction([
    prisma.courseUnit.deleteMany({ where: { courseId: id } }),
    prisma.course.delete({ where: { id } }),
  ])
  if (type === 'unit') return prisma.courseUnit.delete({ where: { id } })
  return prisma.institutionDocument.delete({ where: { id } })
}

export function listEducationCatalogueForAdmin() {
  return prisma.institution.findMany({ orderBy: { name: 'asc' }, include: {
    courses: { orderBy: { title: 'asc' }, include: { units: { orderBy: { title: 'asc' }, select: { id: true, title: true, pdfUrl: true } } } },
    documents: { orderBy: { title: 'asc' }, select: { id: true, title: true, slug: true, description: true, pdfUrl: true } },
  } })
}

export async function replaceEducationPdfRecord(type, id, data) {
  if (type === 'unit') {
    const existing = await prisma.courseUnit.findUnique({ where: { id }, select: { pdfFileId: true } })
    if (!existing) return null
    const record = await prisma.courseUnit.update({ where: { id }, data })
    return { record, oldFileId: existing.pdfFileId }
  }
  const existing = await prisma.institutionDocument.findUnique({ where: { id }, select: { pdfFileId: true } })
  if (!existing) return null
  const record = await prisma.institutionDocument.update({ where: { id }, data })
  return { record, oldFileId: existing.pdfFileId }
}
export function searchCourseUnits(where, take) {
  return Promise.all([
    prisma.courseUnit.findMany({ where, include: { course: { include: { institution: { select: { id: true, name: true, slug: true } } } } }, orderBy: { updatedAt: 'desc' }, take }),
    prisma.courseUnit.count({ where }),
  ])
}
export function findCourseUnitDownload(id) { return prisma.courseUnit.findUnique({ where: { id }, select: { title: true, pdfUrl: true } }) }
export function findCourseUnitStudyMaterial(id) { return prisma.courseUnit.findUnique({ where: { id }, include: { course: { include: { institution: { select: { name: true } } } } } }) }
