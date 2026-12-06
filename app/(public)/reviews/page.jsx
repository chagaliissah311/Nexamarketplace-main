import Image from "next/image";
import Link from "next/link";
import { BadgeCheck, MessageSquareText, Star } from "lucide-react";
import { getMarketplaceReviews } from "@/modules/reviews/index.js";
import { createShareMetadata } from "@/lib/shareMetadata";

export const metadata = createShareMetadata({
  title: "Marketplace Reviews — NexaAfriqa",
  description: "Read ratings and verified-purchase reviews from NexaAfriqa marketplace customers.",
  path: "/reviews",
});

export const dynamic = "force-dynamic";

function Stars({ rating }) {
  return (
    <span className="flex gap-0.5" aria-label={`${rating} out of 5 stars`}>
      {Array.from({ length: 5 }).map((_, index) => (
        <Star key={index} size={16} className={index < rating ? "fill-amber-400 text-amber-400" : "fill-slate-100 text-slate-300"} />
      ))}
    </span>
  );
}

export default async function ReviewsPage() {
  const data = await getMarketplaceReviews().then((result) => JSON.parse(JSON.stringify(result))).catch(() => ({ reviews: [], stats: { average: 0, count: 0 } }));

  return (
    <main className="min-h-[70vh] bg-slate-50/70">
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-6 py-14">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-700">Marketplace feedback</p>
          <h1 className="mt-2 text-4xl font-bold tracking-tight text-slate-900">Real reviews from marketplace customers</h1>
          <p className="mt-4 max-w-2xl text-slate-600">Reviews are submitted by signed-in users. Look for the verified-purchase badge to identify feedback linked to a paid marketplace order.</p>
          <div className="mt-6 inline-flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-5 py-3">
            <strong className="text-2xl text-slate-900">{Number(data.stats.average).toFixed(1)}</strong>
            <Stars rating={Math.round(data.stats.average)} />
            <span className="text-sm text-slate-500">{data.stats.count} review{data.stats.count === 1 ? "" : "s"}</span>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-12">
        {data.reviews.length === 0 ? (
          <div className="ui-card p-8 text-center text-slate-600">
            <MessageSquareText className="mx-auto h-10 w-10" />
            <h2 className="mt-4 text-lg font-semibold text-slate-900">No marketplace reviews yet</h2>
            <p className="mt-2 text-sm text-slate-600">Reviews will appear here after customers share feedback on marketplace listings.</p>
            <Link href="/shop" className="ui-button ui-button-primary mt-6">Browse marketplace</Link>
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2" data-testid="marketplace-reviews">
            {data.reviews.map((review) => (
              <article key={review.id} className="ui-card flex flex-col p-6">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    {review.user?.image ? (
                      <Image src={review.user.image} alt="" width={44} height={44} className="h-11 w-11 rounded-full object-cover" />
                    ) : (
                      <span className="grid h-11 w-11 place-items-center rounded-full bg-slate-100 font-bold text-slate-600">{review.user?.name?.[0] || "U"}</span>
                    )}
                    <div>
                      <p className="font-bold text-slate-900">{review.user?.name || "Marketplace customer"}</p>
                      <p className="text-xs text-slate-500">{new Date(review.createdAt).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" })}</p>
                    </div>
                  </div>
                  {review.verified ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700"><BadgeCheck size={14} /> Verified purchase</span> : null}
                </div>
                <div className="mt-4"><Stars rating={review.rating} /></div>
                <blockquote className="mt-4 flex-1 text-sm leading-6 text-slate-700">“{review.body}”</blockquote>
                <div className="mt-5 border-t border-slate-100 pt-4">
                  <Link href={`/product/${review.product.id}`} className="font-semibold text-slate-900 hover:text-emerald-700">{review.product.name}</Link>
                  <p className="mt-1 text-xs text-slate-500">Sold by {review.product.store?.name || "NexaAfriqa seller"}</p>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
