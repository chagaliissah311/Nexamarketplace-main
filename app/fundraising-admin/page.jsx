import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import FundraisingModerationConsole from "@/components/admin/FundraisingModerationConsole";
import { getFundraisingAdminRole } from "@/modules/fundraising";

export default async function FundraisingModerationPage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");
  const role = await getFundraisingAdminRole(userId);
  if (!role || !["super_admin", "moderator"].includes(role)) redirect("/fundraising-admin/kyc");
  return <FundraisingModerationConsole />;
}