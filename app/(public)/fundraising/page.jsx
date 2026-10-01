import Link from "next/link";
import { cookies } from "next/headers";
import CampaignCard from "@/components/fundraising/CampaignCard";
import { getFeaturedPublicCampaigns, getPublicCampaignPage, getPublicFundraisingCategories } from "@/modules/fundraising";
import { getFundraisingMessages } from "@/lib/fundraisingMessages";

export const revalidate = 300;

export const metadata = {
  title: "Discover fundraisers | NexaAfriqa",
  description: "Discover and support community fundraisers across Kenya.",
  openGraph: {
    title: "Discover fundraisers | NexaAfriqa",
    description: "Discover and support community fundraisers across Kenya.",
    type: "website",
  },
};

function firstValue(value) {
  return Array.isArray(value) ? value[0] : value;
}

function pageHref(page, query, categoryId) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (categoryId) params.set("category", categoryId);
  if (page > 1) params.set("page", String(page));
  const search = params.toString();
  return search ? `/fundraising?${search}` : "/fundraising";
}

function CategoryChip({ category, selected, query }) {
  const params = new URLSearchParams();
  if (category.id) params.set("category", category.id);
  if (query) params.set("q", query);
  const href = params.size ? `/fundraising?${params.toString()}` : "/fundraising";
  return (
    <Link href={href} aria-current={selected ? "page" : undefined} className={`shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition ${selected ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-700 hover:border-emerald-700 hover:text-emerald-800"}`}>
      {category.name}
    </Link>
  );
}

export default async function FundraisingDiscoverPage({ searchParams }) {
  const locale = (await cookies()).get("fundraising_locale")?.value === "sw" ? "sw" : "en";
  const messages = getFundraisingMessages(locale);
  const params = await searchParams;
  const query = (firstValue(params?.q) || "").trim().slice(0, 100);
  const requestedCategory = firstValue(params?.category) || "";
  const requestedPage = Number.parseInt(firstValue(params?.page) || "1", 10);
  const categories = await getPublicFundraisingCategories();
  const categoryId = categories.some((category) => category.id === requestedCategory) ? requestedCategory : null;
  const [results, featured] = await Promise.all([
    getPublicCampaignPage({ query, categoryId, page: requestedPage }),
    !query && !categoryId ? getFeaturedPublicCampaigns() : Promise.resolve([]),
  ]);

  return (
    <main className="min-h-screen bg-[#f7f8f4] pb-16 text-slate-900">
      <section className="fundraising-reveal border-b border-slate-200 bg-[linear-gradient(115deg,#e4f1e9_0%,#f7f8f4_48%,#f5eee2_100%)]">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:py-14 lg:px-8">
          <div className="flex flex-col justify-between gap-7 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-800">{messages.communityGiving}</p>
              <h1 className="mt-3 text-3xl font-bold leading-tight sm:text-4xl">{messages.discoverHeadline}</h1>
              <p className="mt-3 max-w-xl text-base leading-7 text-slate-600">{messages.discoverIntro}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href="/fundraising/dashboard" className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 transition hover:bg-slate-50">{messages.myGiving}</Link>
              <Link href="/fundraising/create" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-emerald-800 px-5 text-sm font-bold text-white transition hover:bg-emerald-900">{messages.createCampaign}</Link>
            </div>
          </div>

          <form action="/fundraising" method="get" className="mt-8 flex flex-col gap-3 sm:flex-row">
            <label className="sr-only" htmlFor="fundraising-search">{messages.searchCampaigns}</label>
            <input id="fundraising-search" name="q" type="search" defaultValue={query} placeholder={messages.searchPlaceholder} className="min-h-12 min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-4 text-base outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100" />
            {categoryId ? <input type="hidden" name="category" value={categoryId} /> : null}
            <button type="submit" className="min-h-12 rounded-xl border border-slate-900 bg-slate-900 px-6 text-sm font-bold text-white transition hover:bg-slate-700">{messages.searchCampaigns}</button>
          </form>

          <nav aria-label="Filter fundraisers by category" className="mt-5 flex gap-2 overflow-x-auto pb-2">
            <CategoryChip category={{ id: "", name: messages.allCauses }} selected={!categoryId} query={query} />
            {categories.map((category) => <CategoryChip key={category.id} category={category} selected={category.id === categoryId} query={query} />)}
          </nav>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 lg:px-8">
        {featured.length ? (
          <section className="pt-10" aria-labelledby="featured-campaigns">
            <div className="mb-5 flex items-end justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-amber-700">{messages.communityGiving}</p>
                <h2 id="featured-campaigns" className="mt-1 text-2xl font-bold">{messages.featuredCampaigns}</h2>
              </div>
              <span className="hidden text-sm text-slate-500 sm:inline">{messages.supportersOptedIn}</span>
            </div>
            <div className="-mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-4 sm:mx-0 sm:grid sm:grid-cols-2 sm:px-0 lg:grid-cols-4">
              {featured.map((campaign) => <div key={campaign.id} className="w-[82vw] max-w-sm shrink-0 snap-start sm:w-auto sm:max-w-none"><CampaignCard campaign={campaign} locale={locale} /></div>)}
            </div>
          </section>
        ) : null}

        <section className="pt-10" aria-labelledby="campaign-results">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-800">{query || categoryId ? messages.searchCampaigns : messages.communityGiving}</p>
              <h2 id="campaign-results" className="mt-1 text-2xl font-bold">{query ? messages.searchResults.replace("{query}", query) : categoryId ? categories.find((item) => item.id === categoryId)?.name : messages.campaignsToExplore}</h2>
            </div>
            <p className="text-sm text-slate-500">{(results.total === 1 ? messages.campaignSingular : messages.campaignCount).replace("{count}", String(results.total))}</p>
          </div>

          {results.items.length ? (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {results.items.map((campaign) => <CampaignCard key={campaign.id} campaign={campaign} locale={locale} />)}
              </div>
              {results.pageCount > 1 ? (
                <nav aria-label="Campaign result pages" className="mt-9 flex items-center justify-center gap-3">
                  <Link aria-disabled={results.page <= 1} tabIndex={results.page <= 1 ? -1 : 0} href={pageHref(results.page - 1, query, categoryId)} className={`rounded-lg border px-4 py-2 text-sm font-semibold ${results.page <= 1 ? "pointer-events-none border-slate-200 text-slate-400" : "border-slate-300 bg-white text-slate-800 hover:bg-slate-50"}`}>Previous</Link>
                  <span className="text-sm text-slate-600">Page {results.page} of {results.pageCount}</span>
                  <Link aria-disabled={results.page >= results.pageCount} tabIndex={results.page >= results.pageCount ? -1 : 0} href={pageHref(results.page + 1, query, categoryId)} className={`rounded-lg border px-4 py-2 text-sm font-semibold ${results.page >= results.pageCount ? "pointer-events-none border-slate-200 text-slate-400" : "border-slate-300 bg-white text-slate-800 hover:bg-slate-50"}`}>Next</Link>
                </nav>
              ) : null}
            </>
          ) : (
            <div className="border-y border-slate-200 py-14 text-center">
              <p className="text-lg font-semibold text-slate-900">{messages.noFundraisers}</p>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-600">{messages.emptyFundraisers}</p>
              <Link href="/fundraising" className="mt-5 inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50">{messages.clearFilters}</Link>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
