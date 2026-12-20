import GuestTicketRecoveryForm from "@/components/GuestTicketRecoveryForm";
import { createShareMetadata } from "@/lib/shareMetadata";

export const metadata = createShareMetadata({
  title: "Recover your tickets | NexaAfriqa",
  description: "Request a fresh private link to retrieve tickets purchased as a guest.",
  path: "/recover-tickets",
  noindex: true,
});

export default function RecoverTicketsPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-16">
      <h1 className="text-3xl font-bold text-slate-900">Recover your tickets</h1>
      <p className="mt-3 text-slate-600">
        No account is needed. Enter the email address used at checkout, and we’ll send a fresh private link if there’s an active guest ticket checkout for it.
      </p>
      <GuestTicketRecoveryForm className="mt-8" />
    </main>
  );
}
