# Server CPU reductions

- Public products and homepage GET/HEAD requests skip Clerk processing, while retaining proxy rate limits, CORS and security headers. All mutations still pass through Clerk.
- Successful public responses allow CDN caching for 60 seconds (30 seconds for filtered product queries), plus 30 seconds of stale-while-revalidate. Redis caching remains in place. Existing Redis data may already be up to five minutes old; CDN freshness is additional. Admin changes do not purge the CDN immediately. Stale product fallback responses use `no-store`.
- Web Vitals samples 10% of page loads, choosing once per browser document so related metrics stay together. Set `NEXT_PUBLIC_WEB_VITALS_SAMPLE_RATE` to a number from `0` (disabled) to `1` (all loads) and rebuild to change it.
- The store dashboard polls its three lists every five minutes, pauses while hidden/offline, and throttles focus refreshes to once per minute. Updates may take five minutes to appear while the dashboard stays open.
- Sentry sends directly to its ingestion service. The hosting tunnel is removed, and CSP allows Sentry ingestion. Browser blockers may now suppress some events.
- Routine proxy and homepage cache-hit logging uses debug level.

Payment reconciliation schedules are unchanged because slowing them requires confirming payment recovery timing requirements.

After deployment, check repeated anonymous requests to `/api/products` and `/api/homepage` for `x-vercel-cache: HIT` (without browser devtools disabling caching). Confirm signed-in reads, homepage writes, dashboard updates and Sentry delivery. Compare Vercel function CPU and invocations for this project before and after deployment; team-wide usage may include other projects. Proxy execution still occurs on cached requests and retains rate-limit work.

Cache header reference: https://vercel.com/docs/caching/cache-control-headers
