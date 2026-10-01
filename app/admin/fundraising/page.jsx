import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import FundraisingModerationConsole from "@/components/admin/FundraisingModerationConsole";
import { getFundraisingAdminRole } from "@/modules/fundraising";

export default async function AdminFundraisingPage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");
  const role = await getFundraisingAdminRole(userId);
  if (!role || !["super_admin", "moderator", "finance"].includes(role)) redirect("/");
  return <FundraisingModerationConsole />;
}
