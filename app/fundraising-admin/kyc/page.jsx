import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import FundraisingKycConsole from "@/components/admin/FundraisingKycConsole";
import { getFundraisingAdminRole } from "@/modules/fundraising";

export default async function FundraisingKycPage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");
  const role = await getFundraisingAdminRole(userId);
  if (!role) redirect("/");
  return <FundraisingKycConsole />;
}