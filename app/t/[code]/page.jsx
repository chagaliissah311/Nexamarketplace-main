import { notFound } from "next/navigation";
import PhysicalTicketPayPage from "@/components/PhysicalTicketPayPage";
import { getPhysicalTicketPublicSummary } from "@/modules/ticketing";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Physical Ticket",
  robots: { index: false, follow: false },
};

export default async function Page({ params }) {
  if (process.env.PHYSICAL_TICKETS_ENABLED !== "true") notFound();
  const { code } = await params;
  const ticket = await getPhysicalTicketPublicSummary(code);
  if (!ticket) notFound();
  return <PhysicalTicketPayPage ticket={ticket} />;
}
