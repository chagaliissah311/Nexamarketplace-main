import Link from "next/link";

const guides = [
  {
    slug: "modern-dance",
    title: "Winning Modern Dance Guide",
    description: "Learn the strategy, choreography setup, and performance polish that judges reward in modern dance competitions.",
  },
  {
    slug: "theatre-play",
    title: "Winning Theatre Play Guide",
    description: "Gain practical direction on story structure, character work, stagecraft, and audience impact for competitive theatre plays.",
  },
];

export default function GuidesPage() {
  return (
    <div className="min-h-screen bg-slate-50 py-16 text-slate-900">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="mb-12 rounded-[2rem] border border-slate-200 bg-white p-10 shadow-lg">
          <p className="text-sm uppercase tracking-[0.3em] text-violet-500 font-semibold">Guides</p>
          <h1 className="mt-4 text-5xl font-extrabold text-slate-900 sm:text-6xl">Performance Guides & PDF Resources</h1>
          <p className="mt-4 max-w-3xl text-lg leading-8 text-slate-600">
            Explore our practical how-to guides for Modern Dance and Theatre Play. Each guide includes structured instructions and a downloadable PDF when available.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          {guides.map((guide) => (
            <Link key={guide.slug} href={`/guides/${guide.slug}`} className="group rounded-[1.75rem] border border-slate-200 bg-white p-8 transition hover:-translate-y-1 hover:shadow-2xl">
              <div className="mb-4 inline-flex rounded-full bg-violet-500 px-4 py-2 text-xs uppercase tracking-[0.35em] text-white">
                {guide.slug.replace("-", " ")}
              </div>
              <h2 className="text-2xl font-semibold text-slate-900 mb-3">{guide.title}</h2>
              <p className="text-slate-600 leading-7">{guide.description}</p>
              <div className="mt-8 inline-flex items-center gap-2 text-violet-600 font-semibold">
                <span>View guide</span>
                <span aria-hidden="true">→</span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
