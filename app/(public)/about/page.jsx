import Image from "next/image";
import Link from "next/link";
import { getHomepageConfig, getPublicProfile } from "@/modules/content";
import { Globe2 } from "lucide-react";
import { createShareMetadata } from "@/lib/shareMetadata";

export const metadata = createShareMetadata({
  title: "About NexaAfriqa",
  description: "NexaAfriqa is Africa's entertainment and creator ecosystem — events, stores, auditions, voting, education, and commerce in one trusted platform.",
  path: "/about",
  type: "article",
});

export const dynamic = "force-dynamic";

const DEFAULT_ABOUT = {
  published: true,
  eyebrow: "THE NEXA STORY",
  title: "Africa's entertainment and creator economy, unified.",
  intro:
    "NexaAfriqa is a digital ecosystem built for African entertainers, creators, vendors, educators, and audiences. From live events and auditions to voting, commerce, rentals, and learning — we give talent the stage and audiences the access they deserve.",
  vision:
    "To make African creativity impossible to ignore by building the infrastructure for talent discovery, creator commerce, and cultural exchange across the continent.",
  mission:
    "We connect creators with opportunity through events, stores, auditions, payments, education, and audience experiences — turning culture into sustainable careers and moments into movements.",
  leadership: [
    {
      id: "issah-chagali",
      name: "Issah Chagali",
      role: "Founder",
      bio: "Building the vision, product, and community behind NexaAfriqa.",
      image: "",
    },
    {
      id: "joshua-pkemoi",
      name: "Joshua Pkemoi",
      role: "Chief Executive Officer",
      bio: "Leading NexaAfriqa's growth, operations, and market expansion.",
      image: "",
    },
  ],
  contributors: [],
  sponsors: [],
  ambassadors: [],
};

function SectionLabel({ children, className = "" }) {
  return (
    <p className={`text-xs font-bold uppercase tracking-[.22em] text-[#6C63FF] ${className}`}>
      {children}
    </p>
  );
}

const SOCIAL_MARKS = { linkedin: "in", instagram: "ig", facebook: "f", x: "X", youtube: "YT" };

function PersonCard({ person }) {
  return (
    <article className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition duration-300 hover:-translate-y-1 hover:border-violet-200 hover:shadow-xl">
      <div className="relative aspect-[3/4] overflow-hidden bg-slate-100">
        {person.image ? (
          <Image
            src={person.image}
            alt={person.imageAlt || person.name}
            fill
            sizes="(min-width: 1024px) 360px, (min-width: 640px) 50vw, 100vw"
            className="object-cover transition duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="grid h-full place-items-center text-5xl font-black text-slate-300">
            {person.name?.charAt(0) || "N"}
          </div>
        )}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 translate-y-3 bg-gradient-to-t from-slate-950/80 via-slate-950/35 to-transparent px-5 pb-5 pt-16 opacity-0 transition duration-300 group-hover:translate-y-0 group-hover:opacity-100">
          <p className="text-xs font-bold uppercase tracking-[.16em] text-white">Meet the team</p>
          {person.profileUrl && <a href={person.profileUrl} target="_blank" rel="noreferrer" className="pointer-events-auto mt-2 inline-flex text-sm font-semibold text-white underline decoration-white/50 underline-offset-4 hover:decoration-white">View professional profile</a>}
        </div>
      </div>
      <div className="p-5">
        <p className="text-xs font-bold uppercase tracking-[.16em] text-[#6C63FF]">
          {person.role}
        </p>
        <h3 className="mt-2 text-xl font-bold text-slate-950">{person.name}</h3>
        {person.bio && (
          <p className="mt-2 text-sm leading-6 text-slate-600">{person.bio}</p>
        )}
        {person.socialLinks?.length > 0 && <div className="mt-5 flex items-center gap-2 border-t border-slate-100 pt-4">{person.socialLinks.map((link) => { const mark = SOCIAL_MARKS[link.platform]; const WebsiteIcon = link.platform === "website" ? Globe2 : null; return mark || WebsiteIcon ? <a key={`${link.platform}-${link.url}`} href={link.url} target="_blank" rel="noreferrer" aria-label={`${person.name} on ${link.platform}`} title={link.platform} className="grid size-9 place-items-center rounded-full border border-slate-200 text-slate-500 transition hover:border-[#6C63FF] hover:bg-violet-50 hover:text-[#6C63FF]">{WebsiteIcon ? <WebsiteIcon size={16} /> : <span aria-hidden="true" className="text-xs font-bold">{mark}</span>}</a> : null })}</div>}
      </div>
    </article>
  );
}

function PeopleSection({ title, items }) {
  if (!items?.length) return null;
  return (
    <section className="mt-16">
      <div className="mb-6 flex items-end justify-between gap-4">
        <h2 className="text-2xl font-bold text-slate-950">{title}</h2>
        <span className="text-sm text-slate-500">{items.length} listed</span>
      </div>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((person) => (
          <PersonCard
            key={person.id || `${person.name}-${person.role}`}
            person={person}
          />
        ))}
      </div>
    </section>
  );
}

function RichCopy({ value, className = "" }) {
  const paragraphs = String(value || "")
    .split(/\n\s*\n|\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  return (
    <div className={className}>
      {paragraphs.map((paragraph, index) => (
        <p key={`${paragraph.slice(0, 20)}-${index}`}>{paragraph}</p>
      ))}
    </div>
  );
}

export default async function AboutPage() {
  const config = await getHomepageConfig();
  const databaseProfile = await getPublicProfile();
  const about = { ...DEFAULT_ABOUT, ...(databaseProfile || config?.aboutPage || {}) };

  if (about.published === false) {
    return <main className="grid min-h-screen place-items-center bg-[#f7f8fc] px-6"><p className="text-center text-slate-500">This profile is not currently published.</p></main>;
  }

  return (
    <main className="min-h-screen bg-[#f7f8fc]">
      <div className="mx-auto max-w-6xl px-6 py-14 sm:px-8 sm:py-20 lg:py-24">
        <header className="grid gap-10 border-b border-slate-200 pb-14 lg:grid-cols-[minmax(0,.9fr)_minmax(0,1.1fr)] lg:gap-20">
          <div>
            <SectionLabel>About NexaAfriqa</SectionLabel>
            <h1 className="mt-5 max-w-xl text-4xl font-black leading-[1.08] tracking-tight text-slate-950 sm:text-5xl lg:text-[4rem]">
              {about.title}
            </h1>
            <div className="mt-8 flex items-center gap-3 text-xs font-semibold uppercase tracking-[.16em] text-slate-400">
              <span className="h-px w-10 bg-[#6C63FF]" aria-hidden="true" />
              NexaAfriqa / About
            </div>
          </div>
          <RichCopy
            value={about.intro}
            className="max-w-2xl space-y-5 self-end text-base leading-8 text-slate-600 sm:text-lg"
          />
        </header>

        <section className="mt-12 grid gap-5 md:grid-cols-2">
          <div className="rounded-2xl bg-slate-950 p-7 text-white shadow-sm sm:p-8">
            <SectionLabel className="text-violet-300">Our vision</SectionLabel>
            <RichCopy
              value={about.vision}
              className="mt-4 space-y-3 text-lg leading-8 sm:text-xl text-slate-100"
            />
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm sm:p-8">
            <SectionLabel>Our mission</SectionLabel>
            <RichCopy
              value={about.mission}
              className="mt-4 space-y-3 text-lg leading-8 text-slate-700 sm:text-xl"
            />
          </div>
        </section>

        <PeopleSection
          title="Founders and executive leadership"
          items={about.leadership}
        />
        <PeopleSection title="Biggest contributors" items={about.contributors} />
        <PeopleSection title="Sponsors" items={about.sponsors} />
        <PeopleSection title="Brand ambassadors" items={about.ambassadors} />

        <section className="mt-16 rounded-2xl border border-slate-200 bg-white p-7 shadow-sm sm:p-8">
          <SectionLabel>Join the ecosystem</SectionLabel>
          <h2 className="mt-3 text-2xl font-bold text-slate-950 sm:text-3xl">
            Perform, sell, teach, vote, or explore.
          </h2>
          <p className="mt-3 max-w-2xl text-base leading-8 text-slate-600 sm:text-lg">
            NexaAfriqa connects African creators with the tools and audiences they need to grow. Whether you’re posting your first event, opening a store, or discovering local talent — you’re already part of the next wave.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/events"
              className="inline-flex items-center rounded-xl bg-[#6C63FF] px-5 py-3 text-sm font-semibold text-white hover:bg-[#6C63FF]/90"
            >
              Explore events
            </Link>
            <Link
              href="/stores"
              className="inline-flex items-center rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-800 hover:border-slate-300 hover:bg-slate-50"
            >
              Browse stores
            </Link>
            <Link
              href="/auth/sign-up"
              className="inline-flex items-center rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-800 hover:border-slate-300 hover:bg-slate-50"
            >
              Create account
            </Link>
          </div>
        </section>

        <section className="mt-16 border-t border-slate-200 pt-8 text-sm text-slate-600">
          <p>
            NexaAfriqa is operated from Eldoret, Kenya. For official enquiries,
            contact{" "}
            <a
              href={`mailto:${
                about.contactEmail || "chagaliissah311@gmail.com"
              }`}
              className="font-semibold text-[#6C63FF] hover:underline"
            >
              {about.contactEmail || "chagaliissah311@gmail.com"}
            </a>
            .
          </p>
        </section>
      </div>
    </main>
  );
}
