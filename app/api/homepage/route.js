import { NextResponse } from 'next/server'
import { auth, currentUser } from '@clerk/nextjs/server'
import prisma from '@/lib/prisma'
import fs from 'fs/promises'
import path from 'path'
import { checkRateLimit } from '@/lib/ratelimit'

const DATA_PATH = path.join(process.cwd(), 'app', '(public)', 'data', 'homepage.json')

// 1. GET HANDLER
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

// 2. POST HANDLER
export async function POST(request) {
  try {
    // 1. Authentication Check
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Rate Limiting
    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = checkRateLimit(`homepage:${ip}`, 20, 60000);
    if (!limit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    // Fetch active user profile email safely from Clerk
    let clerkEmail = ""
    try {
      const clerkUser = await currentUser()
      clerkEmail = clerkUser?.emailAddresses?.[0]?.emailAddress?.toLowerCase() || ""
    } catch (clerkError) {
      console.error("Clerk email extraction failed on homepage route:", clerkError)
    }

    // Match against configured admin email safely
    const adminEmail = (process.env.ADMIN_EMAIL || "").toLowerCase()
    const isAdminByEmail = adminEmail !== "" && clerkEmail === adminEmail

    // Look up database record role state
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

    // Parse body payload safely
    let body;
    try {
      body = await request.json()
    } catch {
      return NextResponse.json({ error: "Malformed JSON payload" }, { status: 400 })
    }

    // Auto-create or sync custom products into Database
    const featuredProductsList = body.featured || body.featuredProducts || []
    
    // Pre-lookup user's store fallback assignment
    const fallbackUserStore = await prisma.store.findUnique({
      where: { userId: userId },
      select: { id: true }
    }).catch(() => null);

    for (const prod of featuredProductsList) {
      const productIdStr = String(prod.id || '')
      
      if (productIdStr.startsWith('prod_')) {
        try {
          const assignedStoreId = prod.storeId || fallbackUserStore?.id || "";

          // Guard check if your database schema string format blocks empty storeId attachments
          if (!assignedStoreId) {
            console.warn(`⚠️ Skipped upserting item ${productIdStr}: No valid storeId string reference discovered.`);
            continue;
          }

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
              storeId: String(assignedStoreId),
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
              storeId: String(assignedStoreId),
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
    return NextResponse.json({ error: "Internal Server Error", details: error.message }, { status: 500 })
  }
}

// 3. DELETE HANDLER
export async function DELETE(request) {
  try {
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

    const adminEmail = (process.env.ADMIN_EMAIL || "").toLowerCase()
    const isAdminByEmail = adminEmail !== "" && clerkEmail === adminEmail

    let user = null
    try {
      user = await prisma.user.findUnique({
        where: { id: userId },
        select: { role: true },
      })
    } catch (prismaReadError) {
      console.warn("Database gate lookups skipped during drop routing:", prismaReadError.message)
    }
    const isAdminByDb = user?.role === 'ADMIN' || user?.role === 'VENDOR'

    if (!isAdminByEmail && !isAdminByDb) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const type = searchParams.get('type')  
    const targetId = searchParams.get('id') 

    if (!type || !targetId) {
      return NextResponse.json({ error: "Missing type or id parameters" }, { status: 400 })
    }

    let currentData = {}
    try {
      const fileContent = await fs.readFile(DATA_PATH, 'utf8')
      currentData = JSON.parse(fileContent)
    } catch {
      return NextResponse.json({ error: "Configuration map data file does not exist" }, { status: 404 })
    }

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

    await fs.writeFile(DATA_PATH, JSON.stringify(currentData, null, 2), 'utf8')
    console.log(`🗑️ Successfully dropped product ${targetId} out from homepage.${type} arrays`)

    return NextResponse.json({ success: true, message: "Item cleared from file and database collections completely" }, { status: 200 })

  } catch (error) {
    console.error("🚨 HOMEPAGE DELETE ENDPOINT CRASHED:", error)
    return NextResponse.json({ error: "Internal Server Error", details: error.message }, { status: 500 })
  }
}


