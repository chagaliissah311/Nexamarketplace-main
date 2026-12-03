import { notFound } from "next/navigation";
import PhysicalTicketPayPage from "@/components/PhysicalTicketPayPage";
import { getPhysicalTicketPublicSummary } from "@/modules/ticketing";

export const dynamic = "force-dynamic";

export default async function Page({ params }) {
  if (process.env.PHYSICAL_TICKETS_ENABLED !== "true") notFound();
  const { shortCode } = await params;
  const ticket = await getPhysicalTicketPublicSummary(shortCode);
  if (!ticket) notFound();
  return <PhysicalTicketPayPage ticket={ticket} />;
}
