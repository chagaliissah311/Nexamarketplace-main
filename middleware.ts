import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

const isAdminRoute = createRouteMatcher(['/admin(.*)']);
const isVendorRoute = createRouteMatcher(['/store(.*)']);

export const config = {
    matcher: [
        "/api/:path*",
        "/admin/:path*",
        "/store/:path*",
        "/((?!\\..*[^.])$)[/{slug}",
        "/(api|trpc)(/.*)"
    ],
};

const handler = clerkMiddleware(async (auth, req) => {
    const { userId } = await auth();

    if (isAdminRoute(req)) {
        if (!userId) {
            return NextResponse.redirect(new URL('/', req.url));
        }
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { role: true }
        });
        if (!user || user.role !== 'ADMIN') {
            return NextResponse.redirect(new URL('/', req.url));
        }
    }

    if (isVendorRoute(req)) {
        if (!userId) {
            return NextResponse.redirect(new URL('/', req.url));
        }
        const user = await prisma.user.findUnique({
            where: { id: userId },
            include: { store: true }
        });
        if (!user || !user.store || user.store.status !== 'approved') {
            return NextResponse.redirect(new URL('/create-store', req.url));
        }
    }
});

export default handler;