import AdminLayout from "@/components/admin/AdminLayout";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import prisma from "@/lib/prisma";

export const metadata = {
    title: "Nexamarketplace. - Admin",
    description: "Nexamarketplace. - Admin",
};

export default async function RootAdminLayout({ children }) {
    const session = await auth();
    const userId = session.userId;
    
    if (!userId) {
        redirect("/");
    }

    let isSuperAdmin = false;

    try {
        const dbUser = await prisma.user.findUnique({
            where: { id: userId },
            select: { role: true, email: true }
        });

        if (dbUser?.role === "ADMIN") {
            isSuperAdmin = true;
        }
    } catch (e) {
        console.error("Admin check error:", e);
    }

    if (!isSuperAdmin) {
        try {
            const { currentUser } = await import("@clerk/nextjs/server");
            const user = await currentUser();
            const userEmails = (user?.emailAddresses || []).map(e => (e?.emailAddress || "").toLowerCase());
            const adminEmails = ["chagaliissah311@gmail.com"];
            if (userEmails.some(email => adminEmails.includes(email))) {
                isSuperAdmin = true;
            }
        } catch (e) {
            console.error("Current user check error:", e);
        }
    }

    if (!isSuperAdmin) {
        redirect("/");
    }

    return (
        <>
            <AdminLayout>
                {children}
            </AdminLayout>
        </>
    );
}

    const adminEmails = ["chagaliissah311@gmail.com"];
    const normalizedEmail = (session as any)?.primaryEmailAddress?.emailAddress
        ? ((session as any).primaryEmailAddress.emailAddress as string).toLowerCase()
        : "";

    let isSuperAdmin = adminEmails.includes(normalizedEmail);

    if (!isSuperAdmin) {
        try {
            const authResult = await requireAdmin(null);
            if (authResult.authorized) {
                isSuperAdmin = true;
            }
        } catch (error) {
            console.error("Admin auth check failed:", error);
        }
    }

    if (!isSuperAdmin) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-100">
                <div className="bg-white p-8 rounded-lg shadow-lg max-w-md">
                    <h1 className="text-2xl font-bold text-red-600 mb-4">Access Denied</h1>
                    <p className="text-slate-600 mb-4">You do not have admin privileges.</p>
                    <p className="text-sm text-slate-500">Debug: userId={userId || "null"}, email={normalizedEmail || "null"}, isSuperAdmin={String(isSuperAdmin)}</p>
                </div>
            </div>
        );
    }

    return (
        <>
            <AdminLayout>
                {children}
            </AdminLayout>
        </>
    );
}
