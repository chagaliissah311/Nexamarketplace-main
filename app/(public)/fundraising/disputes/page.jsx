import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { listDisputes } from "@/modules/fundraising";
import TrustActionForm from "@/components/fundraising/TrustActionForm";
export const dynamic = "force-dynamic";
export default async function Page() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");
  const disputes = await listDisputes(userId);
  return <main className="mx-auto max-w-3xl space-y-5 px-4 py-8"><Link href="/fundraising/dashboard" className="text-emerald-800 underline">My giving</Link><h1 className="text-3xl font-bold">My disputes</h1>{disputes.length === 0 && <p>No disputes. You can report an issue from your donation history.</p>}{disputes.map((dispute) => <article key={dispute.id} className="rounded-xl border bg-white p-5"><h2 className="text-lg font-bold">{dispute.donation.campaign.title}</h2><p className="mt-2">Status: {dispute.status.replaceAll("_", " ")}</p><p className="mt-2 whitespace-pre-wrap">{dispute.reason}</p>{dispute.resolutionNote && <p className="mt-3 text-sm">Finance response: {dispute.resolutionNote}</p>}{dispute.status === "open" && <details className="mt-3"><summary className="cursor-pointer">Withdraw dispute</summary><TrustActionForm endpoint="/api/fundraising/disputes" method="PATCH" values={{ disputeId: dispute.id }} fields={[{ name: "note", label: "Reason", minLength: 10 }]} label="Withdraw dispute" /></details>}</article>)}</main>;
}
