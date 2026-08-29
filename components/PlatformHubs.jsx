import Link from "next/link";
import { ArrowRight, GraduationCap, Home, ShoppingBag, Sparkles } from "lucide-react";

const hubs = [
  { icon: ShoppingBag, title: "Shop the marketplace", text: "Products and bookable services from local sellers.", href: "/shop", color: "bg-emerald-50 text-emerald-700" },
  { icon: Home, title: "Find rentals", text: "Browse Kenyan properties and arrange viewings.", href: "/rentals", color: "bg-blue-50 text-blue-700" },
  { icon: Sparkles, title: "Discover creators", text: "Find talent, entertainment, events, and creative services.", href: "/creators", color: "bg-violet-50 text-violet-700" },
  { icon: GraduationCap, title: "Learn and contribute", text: "Study resources from institutions and contributors.", href: "/study", color: "bg-amber-50 text-amber-700" },
];

export default function PlatformHubs() {
  return (
    <section className="mx-auto max-w-7xl px-6 py-16" aria-labelledby="hubs-heading">
      <div className="max-w-2xl">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-700">Choose your path</p>
        <h2 id="hubs-heading" className="mt-2 text-3xl font-bold tracking-tight text-slate-900">Everything is organized into four simple hubs.</h2>
        <p className="mt-3 text-slate-600">Start with what you need today. You can explore the rest when you are ready.</p>
      </div>
      <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {hubs.map(({ icon: Icon, title, text, href, color }) => (
          <Link key={title} href={href} className="group ui-card p-6 transition hover:-translate-y-1 hover:shadow-lg">
            <span className={`inline-grid h-11 w-11 place-items-center rounded-xl ${color}`}><Icon size={22} aria-hidden="true" /></span>
            <h3 className="mt-5 text-lg font-bold text-slate-900">{title}</h3>
            <p className="mt-2 min-h-12 text-sm leading-6 text-slate-600">{text}</p>
            <span className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-slate-900">Explore <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" /></span>
          </Link>
        ))}
      </div>
    </section>
  );
}
