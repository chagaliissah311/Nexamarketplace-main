import AdminLayout from "@/components/admin/AdminLayout";

export const metadata = {
    title: "Nexamarketplace. - Admin",
    description: "Nexamarketplace. - Admin",
};

export default async function AdminRootLayout({ children }) {
    return (
        <AdminLayout>
            {children}
        </AdminLayout>
    );
}