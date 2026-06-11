import prisma from "@/lib/prisma"
import { getAuth } from "@clerk/nextjs/server"
import { NextResponse } from "next/server"

export async function GET(request) {
    try {
        const { userId, sessionClaims } = await getAuth({ req: request })

        const result = {
            hasUserId: !!userId,
            userId,
            sessionClaims,
            publicMetadata: sessionClaims?.publicMetadata,
            inDatabase: false,
            dbUserRole: null
        }

        if (userId) {
            const user = await prisma.user.findUnique({
                where: { id: userId },
                select: { role: true, email: true, name: true }
            }).catch(() => null)
            result.inDatabase = !!user
            result.dbUserRole = user?.role
            result.userEmail = user?.email
            result.userName = user?.name
        }

        return NextResponse.json(result, { status: 200 })
    } catch (error) {
        console.error("Debug error:", error)
        return NextResponse.json({ error: error.message }, { status: 500 })
    }
}