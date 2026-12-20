import AdminLayout from "@/components/admin/AdminLayout";
import { auth, currentUser } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import clientLogger from '@/lib/clientLogger'
import { isAdministrationUserAdmin } from "@/modules/administration";

export const metadata = {
    title: "NexaAfriqa - Admin",
    description: "NexaAfriqa administration portal.",
    robots: { index: false, follow: false, nocache: true },
};

export default async function AdminRootLayout({ children }) {
    let userId = null;
    try {
        const authResult = await auth();
        userId = authResult.userId;
    } catch (err) {
        clientLogger.error("Admin layout auth() failed:", err);
        redirect("/sign-in");
    }

    if (!userId) {
        redirect("/sign-in");
    }

    let clerkEmail = "";
    try {
        const clerkUser = await currentUser();
        clerkEmail = clerkUser?.emailAddresses?.[0]?.emailAddress?.toLowerCase() || "";
    } catch (err) {
        clientLogger.error("Admin layout currentUser() failed:", err);
    }

    const adminEmail = (process.env.ADMIN_EMAIL || "").toLowerCase();
    const isAdminByEmail = adminEmail !== "" && clerkEmail === adminEmail;

    let isAdminByDb = false;
    try {
        isAdminByDb = await isAdministrationUserAdmin(userId);
    } catch (err) {
        clientLogger.error("Admin layout isUserAdmin() failed:", err);
    }

    if (!isAdminByEmail && !isAdminByDb) {
        clientLogger.warn(`🛑 Blocked unauthorized layout access from User ID: ${userId}, Email: ${clerkEmail}`);
        redirect("/");
    }

    return (
        <AdminLayout>
            {children}
        </AdminLayout>
    );
}
