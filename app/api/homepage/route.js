import { NextResponse } from 'next/server'
import { auth, currentUser } from '@clerk/nextjs/server'
import prisma from '@/lib/prisma'
import fs from 'fs/promises'
import path from 'path'
import { checkRateLimit } from '@/lib/ratelimit'

const DATA_PATH = path.join(process.cwd(), 'app', '(public)', 'data', 'homepage.json')

export async function GET() {
  try {
    const data = await fs.readFile(DATA_PATH, 'utf8')
    return NextResponse.json(JSON.parse(data), {
      headers: { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=300' }
    })
  } catch (err) {
    console.error('Failed to read homepage.json:', err)
    return NextResponse.json({}, { status: 200 })
  }
}

export async function POST(request) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = checkRateLimit(`homepage:${ip}`, 20, 60000);
    if (!limit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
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
    
    const isAdminByDb = user?.role === 'ADMIN';

    if (!isAdminByEmail && !isAdminByDb) {
      console.warn(`🛑 Forbidden homepage JSON write attempt by Email: ${clerkEmail}, ID: ${userId}`)
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    // 5. Parse the body payload safely
    const body = await request.json()

    // ⚡ Auto-create or sync custom products into the Database
    const featuredProductsList = body.featured || body.featuredProducts || []
    
    // Pre-lookup the user's personal store as a backup fallback if they don't select one in the dropdown
    const fallbackUserStore = await prisma.store.findUnique({
      where: { userId: userId },
      select: { id: true }
    }).catch(() => null);

    for (const prod of featuredProductsList) {
      const productIdStr = String(prod.id || '')
      
      if (productIdStr.startsWith('prod_')) {
        try {
          // ✅ FIX: Determine which storeId to assign (UI Choice -> Fallback User Store -> Null)
          const assignedStoreId = prod.storeId || fallbackUserStore?.id || null;

          await prisma.product.upsert({
            where: { id: productIdStr },
            update: {
              name: prod.name || "Untitled Auto-Created Product",
              description: prod.description || "No description provided.",
              price: parseFloat(prod.price || "0"),
              mrp: parseFloat(prod.mrp || prod.price || "0"),
              images: Array.isArray(prod.images) ? prod.images : prod.image ? [prod.image] : [],
              category: prod.category || "MUSIC", 
              isAvailable: prod.isAvailable !== false,
              userId: userId, 
              storeId: assignedStoreId, // ✅ Injected storeId into update map
            },
            create: {
              id: productIdStr,
              name: prod.name || "Untitled Auto-Created Product",
              description: prod.description || "No description provided.",
              price: parseFloat(prod.price || "0"),
              mrp: parseFloat(prod.mrp || prod.price || "0"),
              images: Array.isArray(prod.images) ? prod.images : prod.image ? [prod.image] : [],
              category: prod.category || "MUSIC",
              subCategory: prod.subCategory || "Featured Listings",
              type: "DIGITAL_DOWNLOAD", 
              isAvailable: prod.isAvailable !== false,
              userId: userId, 
              storeId: assignedStoreId, // ✅ Injected storeId into creation blueprints
            }
          })
          console.log(`✨ Successfully synchronized item ${productIdStr} to DB mapped to Store: ${assignedStoreId}`)
        } catch (dbSyncError) {
          console.error(`❌ Failed database product entry syncing for ID ${productIdStr}:`, dbSyncError.message)
        }
      }
    }

    const dirPath = path.dirname(DATA_PATH)
    try {
      await fs.mkdir(dirPath, { recursive: true })
    } catch (dirErr) {
      console.warn("Directory warning resolved:", dirErr.message)
    }

    await fs.writeFile(DATA_PATH, JSON.stringify(body, null, 2), 'utf8')
    console.log("✅ Homepage configurations saved successfully to:", DATA_PATH)
    
    return NextResponse.json({ ok: true }, { status: 200 })

  } catch (error) {
    console.error("🚨 CRITICAL HOMEPAGE JSON WRITE FAILURE:", error)
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 })
  }
}

export async function DELETE(request) {
  try {
    // 1. Re-enforce your exact administrative authentication gate rules
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    let clerkEmail = ""
    try {
      const clerkUser = await currentUser()
      clerkEmail = clerkUser?.emailAddresses?.[0]?.emailAddress?.toLowerCase() || ""
    } catch (clerkError) {
      console.error("Clerk email extract failure on delete action:", clerkError)
    }

    const adminEmail = process.env.ADMIN_EMAIL?.toLowerCase()
    if (!adminEmail) {
      throw new Error("ADMIN_EMAIL environment variable is required")
    }
    const isAdminByEmail = clerkEmail === adminEmail && clerkEmail !== ""

    let user = null
    try {
      user = await prisma.user.findUnique({
        where: { id: userId },
        select: { role: true },
      })
    } catch (prismaReadError) {
      console.warn("Database gate lookups skipped during drop routing:", prismaReadError.message)
    }
    const isAdminByDb = user?.role === 'ADMIN'

    if (!isAdminByEmail && !isAdminByDb) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    // 2. Unpack query string parameter attributes to identify selection target configurations
    const { searchParams } = new URL(request.url)
    const type = searchParams.get('type')  
    const targetId = searchParams.get('id') 

    if (!type || !targetId) {
      return NextResponse.json({ error: "Missing type or id parameters" }, { status: 400 })
    }

    // 3. Read current configurations target file
    let currentData = {}
    try {
      const fileContent = await fs.readFile(DATA_PATH, 'utf8')
      currentData = JSON.parse(fileContent)
    } catch {
      return NextResponse.json({ error: "Configuration map data file does not exist" }, { status: 404 })
    }

    // 4. Filter target arrays dynamically based on key definitions
    if (type === 'featured' || type === 'featuredProducts') {
      const keyName = currentData.featured ? 'featured' : 'featuredProducts'
      if (Array.isArray(currentData[keyName])) {
        currentData[keyName] = currentData[keyName].filter(item => String(item.id) !== String(targetId))
      }
    } else if (type === 'bestSelling') {
      if (Array.isArray(currentData.bestSelling)) {
        currentData.bestSelling = currentData.bestSelling.filter(id => String(id) !== String(targetId))
      }
    } else {
      return NextResponse.json({ error: "Unsupported view type categorization profile" }, { status: 400 })
    }

    // ⚡ Permanently purge the record from your PostgreSQL tables
    if (targetId.startsWith('prod_')) {
      try {
        const existingProduct = await prisma.product.findUnique({
          where: { id: targetId }
        })

        if (existingProduct) {
          await prisma.product.delete({
            where: { id: targetId }
          })
          console.log(`✨ Permanently dropped row record ${targetId} out from Prisma product database`)
        }
      } catch (dbDeleteError) {
        console.error(`❌ DB row deletion execution failed for ID ${targetId}:`, dbDeleteError.message)
      }
    }

    // 5. Rewrite changes to disk storage map container locations
    await fs.writeFile(DATA_PATH, JSON.stringify(currentData, null, 2), 'utf8')
    console.log(`🗑️ Successfully dropped product ${targetId} out from homepage.${type} arrays`)

    // ✅ FIX: Added the clean return statement to conclude the DELETE function safely
    return NextResponse.json({ success: true, message: "Item cleared from file and database collections completely" }, { status: 200 })

  } catch (error) {
    console.error("🚨 HOMEPAGE DELETE ENDPOINT CRASHED:", error)
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 })
  }
}


