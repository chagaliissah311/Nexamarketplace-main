import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export async function GET() {
  try {
    const rentals = await prisma.product.findMany({
      where: { 
        category: "KENYAN_RENTAL_HOUSES", 
        isAvailable: true 
      },
      include: { 
        store: { 
          select: { name: true, email: true } 
        } 
      },
      orderBy: { 
        createdAt: "desc" 
      }
    });

    // Ensures structured valid JSON is returned to the client 100% of the time
    return NextResponse.json({ rentals }, { status: 200 });

  } catch (error) {
    console.error("🚨 DATABASE QUERY CRASH:", error);
    
    // Fallback response ensures JSON.parse won't throw line 1 column 1 errors
    return NextResponse.json(
      { rentals: [], error: "Internal Server Error" }, 
      { status: 500 }
    );
  }
}