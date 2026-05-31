import { clerkMiddleware } from "@clerk/nextjs/server";

export default clerkMiddleware();

export const config = {
  matcher: [
    "/api/:path*",
    "/admin/:path*",
    "/store/:path*",
    "/((?!.*\\..*[^.])$)[/{slug}",
    "/(api|trpc)(/.*)"
  ],
};