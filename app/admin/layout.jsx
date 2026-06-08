import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/adminAuth";
import AdminLayout from "@/components/admin/AdminLayout";

export const metadata = {
    title: "Nexamarketplace. - Admin",
    description: "Nexamarketplace. - Admin",
};

export default async function AdminRootLayout({ children }) {
    const authResult = await requireAdmin();

    if (!authResult.authorized) {
        redirect("/");
    }

    return (
        <AdminLayout>
            {children}
        </AdminLayout>
    );
}