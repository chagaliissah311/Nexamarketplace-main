import prisma from '@/lib/prisma'
import { educationInstitutions } from '@/lib/educationInstitutions'

const staticInstitutionMap = educationInstitutions.reduce((acc, institution) => {
  acc[institution.slug] = institution
  return acc
}, {})

function isPrismaBuildFallbackError(error) {
  const message = error?.message || ''
  return (
    error?.code === 'ECONNREFUSED' ||
    /ECONNREFUSED|database unavailable|connect|circular structure|timeout/i.test(message)
  )
}

function mergeInstitution(institution) {
  const staticData = staticInstitutionMap[institution.slug] ?? {}
  return {
    ...institution,
    image: staticData.image,
    location: staticData.location,
    established: staticData.established,
    type: staticData.type,
    highlights: staticData.highlights || [],
  }
}

export async function getInstitutionSlugs() {
  try {
    const institutions = await prisma.institution.findMany({ select: { slug: true } })
    return institutions.map(({ slug }) => ({ slug }))
  } catch (error) {
    if (isPrismaBuildFallbackError(error)) return []
    throw error
  }
}

export async function getEducationInstitutions() {
  try {
    const institutions = await prisma.institution.findMany({
      include: {
        courses: {
          include: {
            units: true,
          },
        },
        documents: true,
      },
      orderBy: { name: 'asc' },
    })
    return institutions.map(mergeInstitution)
  } catch (error) {
    if (isPrismaBuildFallbackError(error)) return []
    throw error
  }
}

export async function getInstitutionBySlug(slug) {
  try {
    const institution = await prisma.institution.findUnique({
      where: { slug },
      include: {
        courses: {
          include: {
            units: true,
          },
        },
        documents: true,
      },
    })
    if (!institution) return null
    return mergeInstitution(institution)
  } catch (error) {
    if (isPrismaBuildFallbackError(error)) return null
    throw error
  }
}

export async function getInstitutionCourseBySlug(slug, courseSlug) {
  try {
    const course = await prisma.course.findFirst({
      where: { slug: courseSlug },
      include: {
        units: true,
        institution: true,
      },
    })
    if (!course || course.institution.slug !== slug) return null
    return course
  } catch (error) {
    if (error?.code === 'ECONNREFUSED' || /ECONNREFUSED|database unavailable|connect/i.test(error?.message || '')) {
      return null
    }
    throw error
  }
}

export async function getInstitutionCourseUnitBySlug(slug, courseSlug, unitSlug) {
  try {
    const unit = await prisma.courseUnit.findFirst({
      where: { slug: unitSlug },
      include: {
        course: {
          include: {
            institution: true,
          },
        },
      },
    })

    if (!unit || unit.course.slug !== courseSlug || unit.course.institution.slug !== slug) {
      return null
    }

    return unit
  } catch (error) {
    if (isPrismaBuildFallbackError(error)) return null
    throw error
  }
}

export async function getInstitutionDocumentBySlug(slug, docSlug) {
  try {
    const document = await prisma.institutionDocument.findFirst({
      where: { slug: docSlug },
      include: {
        institution: true,
      },
    })
    if (!document || document.institution.slug !== slug) return null
    return document
  } catch (error) {
    if (isPrismaBuildFallbackError(error)) return null
    throw error
  }
}

export async function getInstitutionCourseParams() {
  try {
    const courses = await prisma.course.findMany({
      select: {
        slug: true,
        institution: {
          select: {
            slug: true,
          },
        },
      },
    })
    return courses.map((course) => ({
      slug: course.institution.slug,
      course: course.slug,
    }))
  } catch (error) {
    if (isPrismaBuildFallbackError(error)) return []
    throw error
  }
}

export async function getInstitutionCourseUnitParams() {
  try {
    const units = await prisma.courseUnit.findMany({
      select: {
        slug: true,
        course: {
          select: {
            slug: true,
            institution: {
              select: {
                slug: true,
              },
            },
          },
        },
      },
    })
    return units.map((unit) => ({
      slug: unit.course.institution.slug,
      course: unit.course.slug,
      unit: unit.slug,
    }))
  } catch (error) {
    if (isPrismaBuildFallbackError(error)) return []
    throw error
  }
}

export async function getInstitutionDocumentParams() {
  try {
    const documents = await prisma.institutionDocument.findMany({
      select: {
        slug: true,
        institution: {
          select: {
            slug: true,
          },
        },
      },
    })
    return documents.map((document) => ({
      slug: document.institution.slug,
      doc: document.slug,
    }))
  } catch (error) {
    if (isPrismaBuildFallbackError(error)) return []
    throw error
  }
}
