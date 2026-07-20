import 'dotenv/config'
import fs from 'fs/promises'
import path from 'path'
import { fileURLToPath } from 'url'
import prisma from '../lib/prisma.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const educationFilePath = path.join(__dirname, '../lib/educationInstitutions.js')

async function loadEducationInstitutions() {
  const raw = await fs.readFile(educationFilePath, 'utf-8')
  const marker = 'export const educationInstitutions = '
  const start = raw.indexOf(marker)
  if (start === -1) {
    throw new Error('Could not locate educationInstitutions definition in educationInstitutions.js')
  }

  const arrayStart = raw.indexOf('[', start)
  let depth = 0
  let inString = false
  let stringChar = ''
  let escaped = false
  let end = -1

  for (let i = arrayStart; i < raw.length; i += 1) {
    const char = raw[i]
    if (escaped) {
      escaped = false
      continue
    }
    if (inString) {
      if (char === '\\') {
        escaped = true
      } else if (char === stringChar) {
        inString = false
        stringChar = ''
      }
      continue
    }
    if (char === '"' || char === "'" || char === '`') {
      inString = true
      stringChar = char
      continue
    }
    if (char === '[') {
      depth += 1
    } else if (char === ']') {
      depth -= 1
      if (depth === 0) {
        end = i
        break
      }
    }
  }

  if (end === -1) {
    throw new Error('Could not parse educationInstitutions array boundaries')
  }

  const arraySource = raw.slice(arrayStart, end + 1)
  const institutions = new Function('assets', `return ${arraySource}`)({})
  return institutions
}

async function main() {
  const educationInstitutions = await loadEducationInstitutions()
  for (const institutionData of educationInstitutions) {
    const institution = await prisma.institution.upsert({
      where: { slug: institutionData.slug },
      update: {
        name: institutionData.name,
        description: institutionData.description || null,
        address: institutionData.address || null,
        contact: institutionData.contact || null,
        website: institutionData.website || null,
      },
      create: {
        name: institutionData.name,
        slug: institutionData.slug,
        description: institutionData.description || null,
        address: institutionData.address || null,
        contact: institutionData.contact || null,
        website: institutionData.website || null,
      },
    });

    console.log(`Institution upserted: ${institution.slug}`);

    for (const document of institutionData.documents || []) {
      await prisma.institutionDocument.upsert({
        where: { slug: document.slug },
        update: {
          title: document.title,
          description: document.description || null,
          pdfUrl: document.pdfUrl || null,
          institutionId: institution.id,
        },
        create: {
          title: document.title,
          slug: document.slug,
          description: document.description || null,
          pdfUrl: document.pdfUrl || null,
          institutionId: institution.id,
        },
      });
      console.log(`  Document upserted: ${document.slug}`);
    }

    for (const course of institutionData.courses || []) {
      const courseRow = await prisma.course.upsert({
        where: { slug: course.slug },
        update: {
          title: course.title,
          description: course.description || null,
          institutionId: institution.id,
        },
        create: {
          title: course.title,
          slug: course.slug,
          description: course.description || null,
          institutionId: institution.id,
        },
      });

      console.log(`  Course upserted: ${course.slug}`);

      for (const unit of course.units || []) {
        await prisma.courseUnit.upsert({
          where: { slug: unit.slug },
          update: {
            title: unit.title,
            description: unit.description || null,
            pdfUrl: unit.pdfUrl || null,
            courseId: courseRow.id,
          },
          create: {
            title: unit.title,
            slug: unit.slug,
            description: unit.description || null,
            pdfUrl: unit.pdfUrl || null,
            courseId: courseRow.id,
          },
        });
        console.log(`    Course unit upserted: ${unit.slug}`);
      }
    }
  }

  console.log("Education data inserted successfully for all institutions.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
