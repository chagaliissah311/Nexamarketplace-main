import {
  createEducationRecord, deleteEducationRecord, listEducationCatalogueForAdmin,
  replaceEducationPdfRecord, updateEducationRecord,
} from './education.repository.js'

export const EDUCATION_RECORD_TYPES = ['institution', 'course', 'unit', 'document']
const clean = (value) => typeof value === 'string' ? value.trim() : value
export const makeEducationSlug = (value) => clean(value).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

export function createCatalogueItem(input) {
  if (!EDUCATION_RECORD_TYPES.includes(input.type) || !clean(input.name)) throw new Error('Type, name and slug are required')
  const slug = clean(input.slug) || makeEducationSlug(input.name)
  if (!slug) throw new Error('Type, name and slug are required')
  if (input.type !== 'institution' && !input.parentId) throw new Error('A parent record is required')
  const description = clean(input.description) || null
  if (input.type === 'institution') return createEducationRecord(input.type, { name: clean(input.name), slug, description })
  const data = { title: clean(input.name), slug, description }
  if (input.type === 'course') data.institutionId = input.parentId
  else if (input.type === 'unit') data.courseId = input.parentId
  else data.institutionId = input.parentId
  return createEducationRecord(input.type, data)
}

export function updateCatalogueItem(input) {
  if (!EDUCATION_RECORD_TYPES.includes(input.type) || !input.id || !clean(input.name)) throw new Error('Type, id and name are required')
  const description = clean(input.description) || null
  const slug = clean(input.slug) || makeEducationSlug(input.name)
  const data = input.type === 'institution'
    ? { name: clean(input.name), slug, description }
    : { title: clean(input.name), slug, description }
  return updateEducationRecord(input.type, input.id, data)
}

export function removeCatalogueItem(type, id) {
  if (!EDUCATION_RECORD_TYPES.includes(type) || !id) throw new Error('Type and id are required')
  return deleteEducationRecord(type, id)
}

export function getEducationCatalogueForAdmin() { return listEducationCatalogueForAdmin() }

export function replaceEducationPdf(type, id, pdfUrl, pdfFileId) {
  if (!['unit', 'document'].includes(type)) throw new Error("Invalid type. Must be 'unit' or 'document'.")
  const data = { pdfUrl }
  if (pdfFileId) data.pdfFileId = pdfFileId
  return replaceEducationPdfRecord(type, id, data)
}
