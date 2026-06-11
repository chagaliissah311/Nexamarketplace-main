import AdminLayout from "@/components/admin/AdminLayout";
import { auth, currentUser } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import prisma from "@/lib/prisma";

export const metadata = {
    title: "Nexamarketplace. - Admin",
    description: "Nexamarketplace. - Admin",
};

export default async function AdminRootLayout({ children }) {
    // 1. Enforce active authentication session check
    const { userId } = await auth();
    if (!userId) {
        redirect("/sign-in");
    }

    // 2. Fetch the active user's email directly from the identity session token
    let clerkEmail = "";
    try {
        const clerkUser = await currentUser();
        clerkEmail = clerkUser?.emailAddresses?.[0]?.emailAddress?.toLowerCase() || "";
    } catch (err) {
        console.error("Server layout auth guard extraction failed:", err);
    }

    // 3. Admin email check (no fallback - ADMIN_EMAIL required)
    const adminEmail = process.env.ADMIN_EMAIL?.toLowerCase();
    if (!adminEmail) {
        throw new Error("ADMIN_EMAIL environment variable is required");
    }
    const isAdminByEmail = clerkEmail === adminEmail && clerkEmail !== "";

    // 4. Verify user administrative role directly inside the PostgreSQL instance
    const dbUser = await prisma.user.findUnique({
        where: { id: userId },
        select: { role: true },
    });
    const isAdminByDb = dbUser?.role === "ADMIN" || dbUser?.role === "VENDOR";

    // 5. HARD LOCK: Drop connection and bounce user to home root if authorization bounds fail
    if (!isAdminByEmail && !isAdminByDb) {
        console.warn(`🛑 Blocked unauthorized layout access from User ID: ${userId}, Email: ${clerkEmail}`);
        redirect("/");
    }

    // 6. Access verified: Load child layouts safely
    return (
        <AdminLayout>
            {children}
        </AdminLayout>
    );
}
