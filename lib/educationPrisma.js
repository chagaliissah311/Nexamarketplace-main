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
    courses: staticData.courses || institution.courses || [],
    documents: staticData.documents || institution.documents || [],
  }
}

function mergeCourse(course, institutionSlug) {
  const staticInstitution = staticInstitutionMap[institutionSlug] ?? {}
  const staticCourse = (staticInstitution.courses || []).find((item) => item.slug === course.slug)
  if (!staticCourse) return course

  return {
    ...course,
    title: staticCourse.title || course.title,
    description: staticCourse.description || course.description,
    units: staticCourse.units || course.units || [],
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
      select: {
        id: true,
        slug: true,
        name: true,
        description: true,
      },
      orderBy: { name: 'asc' },
    })
    return institutions.map((institution) => mergeInstitution({
      ...institution,
      courses: [],
      documents: [],
    }))
  } catch (error) {
    if (isPrismaBuildFallbackError(error)) return []
    throw error
  }
}

export async function getInstitutionBySlug(slug) {
  try {
    const institution = await prisma.institution.findUnique({
      where: { slug },
      select: {
        id: true,
        slug: true,
        name: true,
        description: true,
      },
    })
    if (!institution) {
      const staticInstitution = staticInstitutionMap[slug]
      if (!staticInstitution) return null
      return mergeInstitution({
        id: null,
        slug,
        name: staticInstitution.name,
        description: staticInstitution.description,
        courses: staticInstitution.courses || [],
        documents: staticInstitution.documents || [],
      })
    }
    return mergeInstitution({
      ...institution,
      courses: [],
      documents: [],
    })
  } catch (error) {
    if (isPrismaBuildFallbackError(error)) {
      const staticInstitution = staticInstitutionMap[slug]
      if (!staticInstitution) return null
      return mergeInstitution({
        id: null,
        slug,
        name: staticInstitution.name,
        description: staticInstitution.description,
        courses: staticInstitution.courses || [],
        documents: staticInstitution.documents || [],
      })
    }
    throw error
  }
}

export async function getInstitutionCourseBySlug(slug, courseSlug) {
  try {
    const institution = staticInstitutionMap[slug]
    if (!institution) return null

    const staticCourse = (institution.courses || []).find((course) => course.slug === courseSlug)
    if (!staticCourse) return null

    return mergeCourse({
      slug: staticCourse.slug,
      title: staticCourse.title,
      description: staticCourse.description,
      units: staticCourse.units || [],
    }, slug)
  } catch (error) {
    if (isPrismaBuildFallbackError(error)) {
      const institution = staticInstitutionMap[slug]
      if (!institution) return null
      const staticCourse = (institution.courses || []).find((course) => course.slug === courseSlug)
      if (!staticCourse) return null
      return mergeCourse({
        slug: staticCourse.slug,
        title: staticCourse.title,
        description: staticCourse.description,
        units: staticCourse.units || [],
      }, slug)
    }
    throw error
  }
}

export async function getInstitutionCourseUnitBySlug(slug, courseSlug, unitSlug) {
  try {
    return null
  } catch (error) {
    if (isPrismaBuildFallbackError(error)) return null
    throw error
  }
}

export async function getInstitutionDocumentBySlug(slug, docSlug) {
  try {
    const document = await prisma.institutionDocument.findFirst({
      where: { slug: docSlug },
      select: {
        id: true,
        title: true,
        slug: true,
        description: true,
        pdfUrl: true,
        institutionId: true,
      },
    })
    if (!document) return null

    const institution = await prisma.institution.findUnique({
      where: { id: document.institutionId },
      select: { slug: true },
    })

    if (!institution || institution.slug !== slug) return null
    return {
      ...document,
      institution,
    }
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
    if (isPrismaBuildFallbackError(error)) {
      return Object.values(staticInstitutionMap).flatMap((institution) =>
        (institution.courses || []).map((course) => ({
          slug: institution.slug,
          course: course.slug,
        }))
      )
    }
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
