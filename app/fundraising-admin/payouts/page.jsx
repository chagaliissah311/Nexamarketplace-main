import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { getFundraisingAdminRole } from "@/modules/fundraising";
import FundraisingFinanceConsole from "@/components/admin/FundraisingFinanceConsole";
export default async function Page() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");
  if (!["super_admin", "finance"].includes(await getFundraisingAdminRole(userId))) redirect("/fundraising-admin");
  return <FundraisingFinanceConsole />;
}
