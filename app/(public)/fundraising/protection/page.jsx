import Link from "next/link";
import { cookies } from "next/headers";
import { BadgeCheck, FileCheck2, LockKeyhole, RefreshCcw } from "lucide-react";
import { getFundraisingMessages } from "@/lib/fundraisingMessages";

const protections = [
  { icon: FileCheck2, title: "Payments are provider-verified", text: "Donation totals change only after the payment provider confirms the reference, amount, and final status.", swTitle: "Malipo yanathibitishwa na mtoa huduma", swText: "Jumla ya michango hubadilika tu baada ya mtoa malipo kuthibitisha nambari, kiasi na hali ya mwisho." },
  { icon: BadgeCheck, title: "Organizers are reviewed", text: "Campaigns enter moderation before publication. Verified identity badges are shown only when organizer verification is approved.", swTitle: "Waratibu hukaguliwa", swText: "Kampeni hukaguliwa kabla ya kuchapishwa. Alama ya utambulisho huonyeshwa tu baada ya uthibitisho kuidhinishwa." },
  { icon: LockKeyhole, title: "Fees and allocations are recorded", text: "Platform fees, payment-provider fees, and beneficiary proceeds are stored separately and shown in the campaign allocation breakdown.", swTitle: "Ada na mgao hurekodiwa", swText: "Ada za jukwaa na za mtoa malipo pamoja na fedha za mnufaika huhifadhiwa kando na kuonyeshwa wazi." },
  { icon: RefreshCcw, title: "Disputes and refunds are tracked", text: "Donors can open a dispute. Finance reviews each case, and refund outcomes remain auditable; uncertain provider outcomes are not resent automatically.", swTitle: "Malalamiko na marejesho hufuatiliwa", swText: "Wachangiaji wanaweza kufungua malalamiko. Fedha hukagua kila kesi; hali isiyojulikana haitumwi tena moja kwa moja." },
];

export default async function FundraisingProtectionPage() {
  const locale = (await cookies()).get("fundraising_locale")?.value === "sw" ? "sw" : "en";
  const messages = getFundraisingMessages(locale);
  return <main className="min-h-screen bg-[#f7f8f4] px-4 py-10 text-slate-900 sm:px-8">
    <div className="mx-auto max-w-4xl">
      <Link href="/fundraising" className="text-sm font-semibold text-emerald-800 underline">{messages.backToFundraising}</Link>
      <p className="mt-8 text-xs font-bold uppercase tracking-[0.16em] text-emerald-800">{messages.fundraising}</p>
      <h1 className="mt-2 max-w-3xl text-4xl font-bold leading-tight">{messages.moneyProtected}</h1>
      <p className="mt-4 max-w-2xl text-base leading-7 text-slate-600">{locale === "sw" ? "Hali ya malipo, ukaguzi wa kampeni, mgawanyo wa ada na maamuzi ya marejesho hufuatiliwa kuanzia malipo hadi ukaguzi wa fedha." : "We make payment status, campaign review, fee allocation, and refund decisions traceable from checkout through finance review."}</p>
      <div className="mt-8 divide-y divide-slate-200 border-y border-slate-200">
        {protections.map(({ icon: Icon, title, text, swTitle, swText }) => <section key={title} className="grid gap-3 py-6 sm:grid-cols-[36px_1fr]"><Icon className="text-emerald-800" size={24} aria-hidden="true" /><div><h2 className="text-lg font-semibold">{locale === "sw" ? swTitle : title}</h2><p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">{locale === "sw" ? swText : text}</p></div></section>)}
      </div>
      <p className="mt-6 text-sm text-slate-600">For a campaign-specific allocation, open the campaign and review its public transparency section.</p>
    </div>
  </main>;
}