export const metadata = {
  title: "About NexaAfriqa",
  description: "Meet the leadership and community behind NexaAfriqa.",
};

import { getHomepageConfig, getPublicProfile } from "@/modules/content";

export const dynamic = "force-dynamic";

const DEFAULT_ABOUT = {
  published: true,
  eyebrow: "THE PEOPLE BEHIND NEXAAFRIQA",
  title: "Built for Africa's next opportunity.",
  intro: "NexaAfriqa is a Kenyan-first marketplace connecting people, talent, services, products, and learning in one trusted place.",
  vision: "To make opportunity easier to discover, access, and grow across Africa.",
  mission: "We equip creators, local businesses, and communities with practical tools to be seen, trusted, and paid fairly.",
  leadership: [
    { id: "issah-chagali", name: "Issah Chagali", role: "Founder", bio: "Building the vision and community that powers NexaAfriqa.", image: "" },
    { id: "joshua-pkemoi", name: "Joshua Pkemoi", role: "Chief Executive Officer", bio: "Leading NexaAfriqa's growth and day-to-day execution.", image: "" },
  ],
  contributors: [],
  sponsors: [],
  ambassadors: [],
};

function PersonCard({ person }) {
  return (
    <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="aspect-[4/3] bg-slate-100">
        {person.image ? <img src={person.image} alt={person.imageAlt || person.name} className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-5xl font-black text-slate-300">{person.name?.charAt(0) || "N"}</div>}
      </div>
      <div className="p-5"><p className="text-xs font-bold uppercase tracking-[.16em] text-[#6C63FF]">{person.role}</p><h3 className="mt-2 text-xl font-bold text-slate-950">{person.name}</h3>{person.bio && <p className="mt-2 text-sm leading-6 text-slate-600">{person.bio}</p>}</div>
    </article>
  );
}

function PeopleSection({ title, items }) {
  if (!items?.length) return null;
  return <section className="mt-16"><div className="mb-6 flex items-end justify-between gap-4"><h2 className="text-2xl font-bold text-slate-950">{title}</h2><span className="text-sm text-slate-500">{items.length} listed</span></div><div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{items.map((person) => <PersonCard key={person.id || `${person.name}-${person.role}`} person={person} />)}</div></section>;
}

function RichCopy({ value, className = "" }) {
  const paragraphs = String(value || "").split(/\n\s*\n|\n/).map((paragraph) => paragraph.trim()).filter(Boolean);
  return <div className={className}>{paragraphs.map((paragraph, index) => <p key={`${paragraph.slice(0, 20)}-${index}`}>{paragraph}</p>)}</div>;
}

export default async function AboutPage() {
  const config = await getHomepageConfig();
  const databaseProfile = await getPublicProfile();
  const about = { ...DEFAULT_ABOUT, ...(databaseProfile || config?.aboutPage || {}) };

  return (
    <main className="min-h-screen bg-[#f7f8fc]">
      <div className="mx-auto max-w-6xl px-6 py-14 sm:px-8 sm:py-20 lg:py-24">
        <header className="grid gap-10 border-b border-slate-200 pb-14 lg:grid-cols-[minmax(0,.9fr)_minmax(0,1.1fr)] lg:gap-20"><div><p className="text-xs font-bold uppercase tracking-[.2em] text-[#6C63FF]">{about.eyebrow}</p><h1 className="mt-5 max-w-xl text-4xl font-black leading-[1.08] tracking-tight text-slate-950 sm:text-5xl lg:text-[4rem]">{about.title}</h1><div className="mt-8 flex items-center gap-3 text-xs font-semibold uppercase tracking-[.16em] text-slate-400"><span className="h-px w-10 bg-[#6C63FF]" />NexaAfriqa / About</div></div><RichCopy value={about.intro} className="max-w-2xl space-y-5 self-end text-base leading-8 text-slate-600 sm:text-lg" /></header>
        <section className="mt-12 grid gap-5 md:grid-cols-2"><div className="rounded-2xl bg-slate-950 p-7 text-white shadow-sm sm:p-8"><p className="text-xs font-bold uppercase tracking-[.16em] text-violet-300">Our vision</p><RichCopy value={about.vision} className="mt-4 space-y-3 text-lg leading-8 sm:text-xl" /></div><div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm sm:p-8"><p className="text-xs font-bold uppercase tracking-[.16em] text-[#6C63FF]">Our mission</p><RichCopy value={about.mission} className="mt-4 space-y-3 text-lg leading-8 text-slate-700 sm:text-xl" /></div></section>
        <PeopleSection title="Founders and executive leadership" items={about.leadership} />
        <PeopleSection title="Biggest contributors" items={about.contributors} />
        <PeopleSection title="Sponsors" items={about.sponsors} />
        <PeopleSection title="Brand ambassadors" items={about.ambassadors} />
        <section className="mt-16 border-t border-slate-200 pt-8 text-sm text-slate-600"><p>NexaAfriqa is operated from Eldoret, Kenya. For official enquiries, contact <a href={`mailto:${about.contactEmail || "chagaliissah311@gmail.com"}`} className="font-semibold text-[#6C63FF] hover:underline">{about.contactEmail || "chagaliissah311@gmail.com"}</a>.</p></section>
      </div>
    </main>
  );
}

