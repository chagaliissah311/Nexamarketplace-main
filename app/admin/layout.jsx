import AdminLayout from "@/components/admin/AdminLayout";
import { auth, currentUser } from "@clerk/nextjs/server";
import prisma from "@/lib/prisma";

export const metadata = {
    title: "Nexamarketplace. - Admin",
    description: "Nexamarketplace. - Admin",
};

export default async function RootAdminLayout({ children }) {
    const session = auth();
    const userId = session.userId;

    const adminEmails = ["chagaliissah311@gmail.com"];

    let isSuperAdmin = false;

    try {
        const dbUser = await prisma.user.findUnique({
            where: { id: userId || "" },
            select: { role: true, email: true }
        });

        if (dbUser?.role === "ADMIN" || dbUser?.email && adminEmails.includes(dbUser.email.toLowerCase())) {
            isSuperAdmin = true;
        }
    } catch (e) {
        console.error("Admin check error:", e);
    }

    if (!isSuperAdmin && userId) {
        try {
            const user = await currentUser();
            const userEmails = (user?.emailAddresses || []).map(e => (e?.emailAddress || "").toLowerCase());
            if (userEmails.some(email => adminEmails.includes(email))) {
                isSuperAdmin = true;
            }
        } catch (e) {
            console.error("Current user check error:", e);
        }
    }

    if (!isSuperAdmin) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-100">
                <div className="bg-white p-8 rounded-lg shadow-lg max-w-md">
                    <h1 className="text-2xl font-bold text-red-600 mb-4">Access Denied</h1>
                    <p className="text-slate-600 mb-4">You do not have admin privileges.</p>
                    <p className="text-sm text-slate-500">Debug: userId={userId || "null"}, isSuperAdmin={String(isSuperAdmin)}</p>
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