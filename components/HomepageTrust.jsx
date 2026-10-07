import Link from "next/link";
import { BadgeCheck, CreditCard, RotateCcw, ShieldCheck, Star } from "lucide-react";

const signals = [
  { icon: BadgeCheck, title: "Verified sellers", text: "Identity and store checks", href: "/stores" },
  { icon: ShieldCheck, title: "Buyer protection", text: "Disputes and evidence tracking", href: "/disputes" },
  { icon: RotateCcw, title: "Clear refund process", text: "Order-linked resolution", href: "/terms-of-service" },
  { icon: CreditCard, title: "Secure payments", text: "Online payments currently unavailable", href: "/cart" },
  { icon: Star, title: "Real reviews", text: "Reviews from marketplace users", href: "/reviews" },
];

export default function HomepageTrust() {
  return (
    <section aria-labelledby="trust-heading" className="border-y border-slate-200 bg-slate-50/80">
      <div className="mx-auto max-w-7xl px-6 py-8">
        <div className="mb-5 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-700">Built for confident transactions</p>
            <h2 id="trust-heading" className="mt-1 text-xl font-bold text-slate-900">Know who you are dealing with and what happens if something goes wrong.</h2>
          </div>
          <Link href="/terms-of-service" className="text-sm font-semibold text-slate-700 underline-offset-4 hover:underline">Read our marketplace policies</Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {signals.map(({ icon: Icon, title, text, href }) => (
            <Link key={title} href={href} className="rounded-2xl border border-slate-200 bg-white p-4 transition hover:-translate-y-0.5 hover:shadow-md">
              <Icon className="h-5 w-5 text-emerald-600" aria-hidden="true" />
              <h3 className="mt-3 text-sm font-bold text-slate-900">{title}</h3>
              <p className="mt-1 text-xs leading-5 text-slate-500">{text}</p>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
