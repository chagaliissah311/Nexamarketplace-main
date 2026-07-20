import prisma from '@/lib/prisma'
import { educationInstitutions } from '@/lib/educationInstitutions'

const staticInstitutionMap = educationInstitutions.reduce((acc, institution) => {
  acc[institution.slug] = institution
  return acc
}, {})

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
  const institutions = await prisma.institution.findMany({ select: { slug: true } })
  return institutions.map(({ slug }) => ({ slug }))
}

export async function getEducationInstitutions() {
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
}

export async function getInstitutionBySlug(slug) {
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
}

export async function getInstitutionCourseBySlug(slug, courseSlug) {
  const course = await prisma.course.findFirst({
    where: { slug: courseSlug },
    include: {
      units: true,
      institution: true,
    },
  })
  if (!course || course.institution.slug !== slug) return null
  return course
}

export async function getInstitutionCourseUnitBySlug(slug, courseSlug, unitSlug) {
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
}

export async function getInstitutionDocumentBySlug(slug, docSlug) {
  const document = await prisma.institutionDocument.findFirst({
    where: { slug: docSlug },
    include: {
      institution: true,
    },
  })
  if (!document || document.institution.slug !== slug) return null
  return document
}

export async function getInstitutionCourseParams() {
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
}

export async function getInstitutionCourseUnitParams() {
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
}

export async function getInstitutionDocumentParams() {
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
}
