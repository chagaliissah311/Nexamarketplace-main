import AdminLayout from "@/components/admin/AdminLayout";
import { auth, currentUser } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";

export const metadata = {
    title: "Nexamarketplace. - Admin",
    description: "Nexamarketplace. - Admin",
};

export default async function RootAdminLayout({ children }) {
    const { userId } = auth();
    
    if (!userId) {
        redirect("/");
    }

    const user = await currentUser();
    const adminEmails = ["chagaliissah311@gmail.com"];
    const normalizedEmail = (user?.emailAddresses?.find(e => e.id === user.primaryEmailAddressId)?.emailAddress || "").toLowerCase();
    const isSuperAdmin = adminEmails.includes(normalizedEmail);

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
