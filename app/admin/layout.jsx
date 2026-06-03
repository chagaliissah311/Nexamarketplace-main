import AdminLayout from "@/components/admin/AdminLayout";
import { requireAdmin } from "@/lib/adminAuth";
import { redirect } from "next/navigation";

export const metadata = {
    title: "Nexamarketplace. - Admin",
    description: "Nexamarketplace. - Admin",
};

export default async function RootAdminLayout({ children }) {
    const { authorized } = await requireAdmin(null);

    if (!authorized) {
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
