import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { getFundraisingAdminRole } from "@/modules/fundraising";
import FundraisingDisputesConsole from "@/components/admin/FundraisingDisputesConsole";

export const dynamic = "force-dynamic";

export default async function Page() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");
  if (!["super_admin", "finance"].includes(await getFundraisingAdminRole(userId))) redirect("/fundraising-admin");
  return <FundraisingDisputesConsole />;
}