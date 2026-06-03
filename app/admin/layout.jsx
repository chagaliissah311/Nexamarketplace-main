import AdminLayout from "@/components/admin/AdminLayout";
import { auth, currentUser } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";

export const metadata = {
    title: "Nexamarketplace. - Admin",
    description: "Nexamarketplace. - Admin",
};

export default async function RootAdminLayout({ children }) {
    const session = auth();
    const userId = session.userId;
    
    if (!userId) {
        redirect("/");
    }

    const user = await currentUser();
    const primaryEmail = user?.primaryEmailAddress?.emailAddress || "";
    const adminEmails = ["chagaliissah311@gmail.com"];
    const isSuperAdmin = adminEmails.includes(primaryEmail.toLowerCase());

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
