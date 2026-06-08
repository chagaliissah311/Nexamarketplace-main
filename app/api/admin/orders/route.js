import prisma from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

export async function GET(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Lookup user profile details to ensure access is authorized
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });

    // Permit entry if account is an ADMIN or VENDOR 
    if (user?.role !== "ADMIN" && user?.role !== "VENDOR") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Vendors should only see their specific orders; Admins can see everything
    const queryOptions = {};
    if (user.role === "VENDOR") {
      queryOptions.where = {
        products: {
          some: {
            store: { userId: userId } // Adjust mapping logic to match your schema layout
          }
        }
      };
    }

    const orders = await prisma.order.findMany(queryOptions);
    return NextResponse.json({ orders }, { status: 200 });

  } catch (error) {
    console.error("Orders fetch endpoint error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
