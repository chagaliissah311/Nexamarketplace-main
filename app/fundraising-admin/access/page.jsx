import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import FundraisingAdminAccessConsole from "@/components/admin/FundraisingAdminAccessConsole";
import { getFundraisingAdminRole } from "@/modules/fundraising";

export default async function FundraisingAdminAccessPage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");
  if (await getFundraisingAdminRole(userId) !== "super_admin") redirect("/fundraising-admin");
  return <FundraisingAdminAccessConsole />;
}