import { auth } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import imagekit from '@/configs/imageKit'
import { validateUploadFile } from '@/lib/mediaUploadValidation'
import { sanitizeText } from '@/lib/sanitize'

async function uploadPhotos(files) {
  const urls = []
  for (const file of files) {
    if (!(file instanceof File) || !file.name) continue
    const validation = validateUploadFile(file, { allowedTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'], maxSizeBytes: 10 * 1024 * 1024, fieldName: file.name || 'image' })
    if (!validation.ok) {
      console.warn(validation.error)
      continue
    }

    try {
      const buffer = Buffer.from(await file.arrayBuffer())
      const response = await imagekit.upload({
        file: buffer,
        fileName: `creators/${Date.now()}-${file.name}`,
        folder: 'creator-applications',
      })
      urls.push(imagekit.url({ path: response.filePath, transformation: [{ quality: 'auto' }, { format: 'webp' }, { width: '1200' }] }))
    } catch (err) {
      console.warn('Creator photo upload failed', err)
    }
  }
  return urls
}

export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const store = await prisma.store.findFirst({
      where: { userId, status: 'approved', isActive: true }
    })

    if (!store) {
      return NextResponse.json({
        error: 'You must have an approved store before applying as a creator.'
      }, { status: 403 })
    }

    const formData = await request.formData()
    const name = sanitizeText(formData.get('name')?.toString())
    const email = sanitizeText(formData.get('email')?.toString()).toLowerCase()
    const phone = sanitizeText(formData.get('phone')?.toString()) || null
    const bio = sanitizeText(formData.get('bio')?.toString()) || null
    const photoFiles = formData.getAll('photos').filter((file) => file instanceof File)

    if (!name || !email) return NextResponse.json({ error: 'Name and email required' }, { status: 400 })

    const existing = await prisma.creatorApplication.findFirst({ where: { userId } })
    if (existing) {
      return NextResponse.json({
        error: 'You already have a creator application.',
        applicationId: existing.id,
        status: existing.status,
      }, { status: 409 })
    }

    const portfolio = await uploadPhotos(photoFiles)

    const app = await prisma.creatorApplication.create({
      data: {
        name,
        email: String(email).toLowerCase().trim(),
        phone,
        bio,
        portfolio: portfolio.length ? portfolio : null,
        userId,
      }
    })

    return NextResponse.json({ ok: true, id: app.id })
  } catch (err) {
    console.error('Creator apply error', err)
    const message = err instanceof Error && err.message
      ? err.message
      : 'Unable to submit creator application right now.'

    return NextResponse.json({
      error: message.includes('ImageKit') || message.includes('database') || message.includes('timeout')
        ? 'The creator application service is temporarily unavailable. Please try again later.'
        : 'Unable to submit creator application right now.'
    }, { status: 500 })
  }
}
