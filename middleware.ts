import { clerkMiddleware } from "@clerk/nextjs/server";

export const config = {
  matcher: [
    "/api/:path*",
    "/admin/:path*",
    "/store/:path*",
    "/((?!.*\\..*[^.])$)[/{slug}",
    "/(api|trpc)(/.*)"
  ],
};

const handler = clerkMiddleware();

export default handler;