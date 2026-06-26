import AdminLayout from "@/components/admin/AdminLayout";
import { auth, currentUser } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import clientLogger from '@/lib/clientLogger'
import { isUserAdmin } from "@/services/admin.service";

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
        clientLogger.error("Server layout auth guard extraction failed:", err);
    }

    // 3. Admin email check (no fallback - ADMIN_EMAIL required)
    const adminEmail = process.env.ADMIN_EMAIL?.toLowerCase();
    if (!adminEmail) {
        throw new Error("ADMIN_EMAIL environment variable is required");
    }
    const isAdminByEmail = clerkEmail === adminEmail && clerkEmail !== "";

    // 4. Verify user administrative role
    const isAdminByDb = await isUserAdmin(userId);

    // 5. HARD LOCK: Drop connection and bounce user to home root if authorization bounds fail
    if (!isAdminByEmail && !isAdminByDb) {
        clientLogger.warn(`🛑 Blocked unauthorized layout access from User ID: ${userId}, Email: ${clerkEmail}`);
        redirect("/");
    }

    // 6. Access verified: Load child layouts safely
    return (
        <AdminLayout>
            {children}
        </AdminLayout>
    );
}
