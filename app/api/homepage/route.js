import { NextResponse } from 'next/server'
import { auth, currentUser } from '@clerk/nextjs/server'
import prisma from '@/lib/prisma'
import fs from 'fs/promises'
import path from 'path'

const DATA_PATH = path.join(process.cwd(), 'app', '(public)', 'data', 'homepage.json')

export async function GET() {
  try {
    const data = await fs.readFile(DATA_PATH, 'utf8')
    return NextResponse.json(JSON.parse(data), {
      headers: { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=300' }
    })
  } catch (err) {
    console.error('Failed to read homepage.json:', err)
    // Return an empty configuration block with a successful status to prevent frontend breakages
    return NextResponse.json({}, { status: 200 })
  }
}

export async function POST(request) {
  try {
    // 1. Enforce active authentication securely via Clerk tokens
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // 2. Fetch the active user profile's email directly from Clerk
    let clerkEmail = ""
    try {
      const clerkUser = await currentUser()
      clerkEmail = clerkUser?.emailAddresses?.[0]?.emailAddress?.toLowerCase() || ""
    } catch (clerkError) {
      console.error("Clerk email extraction failed on homepage route:", clerkError)
    }

    // 3. Match against configured admin email (required in env)
    const adminEmail = process.env.ADMIN_EMAIL?.toLowerCase()
    if (!adminEmail) {
      throw new Error("ADMIN_EMAIL environment variable is required")
    }
    const isAdminByEmail = clerkEmail === adminEmail && clerkEmail !== ""

    // 4. Look up your database record role state as a secondary fallback
    let user = null
    try {
      user = await prisma.user.findUnique({
        where: { id: userId },
        select: { role: true },
      })
    } catch (prismaReadError) {
      console.warn("Database user check skipped during initialization:", prismaReadError.message)
    }
    
    const isAdminByDb = user?.role === 'ADMIN' || user?.role === 'VENDOR'

    // Gate bypass: If email matches or DB record has permissions, allow the action
    if (!isAdminByEmail && !isAdminByDb) {
      console.warn(`🛑 Forbidden homepage JSON write attempt by Email: ${clerkEmail}, ID: ${userId}`)
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    // 5. Parse the body payload safely
    const body = await request.json()

    // FIX A: Resolve the absolute destination folder path dynamically
    const dirPath = path.dirname(DATA_PATH)
    
    // FIX B: Ensure the destination directories exist before attempting to write to prevent a 500 error
    try {
      await fs.mkdir(dirPath, { recursive: true })
    } catch (dirErr) {
      console.warn("Directory warning resolved:", dirErr.message)
    }

    // 6. Safely overwrite your file configurations using clear string encoding parameters
    await fs.writeFile(DATA_PATH, JSON.stringify(body, null, 2), 'utf8')
    console.log("✅ Homepage configurations saved successfully to:", DATA_PATH)
    
    return NextResponse.json({ ok: true }, { status: 200 })

  } catch (error) {
    // Check your terminal window to see the precise file system error details if this logs
    console.error("🚨 CRITICAL HOMEPAGE JSON WRITE FAILURE:", error)
    return NextResponse.json({ error: "Internal Server Error", details: error.message }, { status: 500 })
  }
}
