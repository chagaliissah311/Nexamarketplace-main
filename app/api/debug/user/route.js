import prisma from "@/lib/prisma"
import { auth } from "@clerk/nextjs/server"
import { NextResponse } from "next/server"
import { requireAdmin } from "@/lib/adminAuth"
import logger from "@/lib/logger"

const log = logger.child({ route: "/api/debug/user" });

export const dynamic = "force-dynamic";

export async function GET(request) {
    try {
        const requestId = request.headers.get('x-request-id') || null
        const logReq = log.child({ requestId })
        // Restrict debug endpoint to localhost in production unless explicitly allowed
        const ip = (request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || '').split(',')[0]?.trim() || '';
        if (process.env.NODE_ENV === 'production' && process.env.ALLOW_REMOTE_DEBUG !== 'true') {
            const allowed = ['127.0.0.1', '::1', 'localhost', ''].includes(ip);
            if (!allowed) {
                logReq.warn({ ip }, 'Blocked remote debug access (production)');
                return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
            }
        }

        // 🔐 Gate: Require admin authentication
        const admin = await requireAdmin(request);
        if (!admin.authorized) {
            logReq.warn({ reason: admin.reason }, "Unauthorized debug endpoint access attempt");
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const { userId, sessionClaims } = await auth()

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

        logReq.info({ userId: admin.userId }, "Debug user info retrieved");
        return NextResponse.json(result, { status: 200 })
    } catch (error) {
        log.error({ error: { message: error.message, stack: error.stack } }, "Debug endpoint error");
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 })
    }
}