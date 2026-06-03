import AdminLayout from "@/components/admin/AdminLayout";
import { requireAdmin } from "@/lib/adminAuth";
import { redirect } from "next/navigation";

export const metadata = {
    title: "Nexamarketplace. - Admin",
    description: "Nexamarketplace. - Admin",
};

export default async function RootAdminLayout({ children }) {
    const authResult = await requireAdmin(null);

    if (!authResult.authorized) {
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
