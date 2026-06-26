# Staged Deployment Checklist

**Current Status:** Build ✅ | Tests ✅ | Lint ✅ (0 errors)

This checklist guides you from local testing through production launch.

---

## Stage 1: Local Pre-Staging (Next 1–2 hours)

- [ ] **Verify production build locally**
  ```bash
  npm run build
  npm start
  ```
  Navigate to `http://localhost:3000` and test core flows:
  - Store creation & product listing
  - Cart & checkout
  - Order placement & payment callback
  - Admin dashboard access

- [ ] **Run smoke tests** (manual or automated)
  - Create a test store
  - Add 2–3 products
  - Place a test order
  - Verify product caches invalidate after changes

- [ ] **Check environment variables locally**
  Copy `.env.example` to `.env.local` and populate:
  ```
  DATABASE_URL=<your-staging-db>
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=<key>
  CLERK_SECRET_KEY=<key>
  UPSTASH_REDIS_REST_URL=<url>
  UPSTASH_REDIS_REST_TOKEN=<token>
  IMAGEKIT_PUBLIC_KEY=<key>
  IMAGEKIT_PRIVATE_KEY=<key>
  NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT=<url>
  ALGOLIA_APP_ID=<id>
  ALGOLIA_API_KEY=<key>
  STRIPE_SECRET_KEY=<key> (or MPESA equivalent)
  ADMIN_EMAIL=<your-admin-email>
  SENTRY_AUTH_TOKEN=<token> (optional)
  ```

- [ ] **Run database migrations**
  ```bash
  npx prisma migrate deploy
  npx prisma db seed  # if you have seed files
  ```

---

## Stage 2: Staging Deployment (1–2 days)

### 2.1 Choose Hosting & Provision Infrastructure

**Option A: Vercel (Recommended for Next.js)**
- [ ] Create Vercel account and link GitHub repo
**CDN / Edge caching**
- [ ] Configure a CDN (Vercel Edge or Cloudflare) to serve static assets. If using a CDN, set `NEXT_PUBLIC_CDN_URL` to the CDN host. Example:
  - `NEXT_PUBLIC_CDN_URL=https://cdn.example.com`
  - Ensure `Cache-Control` headers are preserved by the CDN.

- [ ] Set environment variables in Vercel dashboard under Settings > Environment Variables
- [ ] Deploy: push to `main` or use "Deploy Now" button
- [ ] Staging URL provided automatically (e.g., `nexamarketplace-staging.vercel.app`)

**Option B: Railway / Fly.io / Self-hosted**
- [ ] Provision PostgreSQL instance
- [ ] Provision Redis (Upstash REST or local/managed)
- [ ] Deploy Next.js app (Railway: connect GitHub repo, Fly: use `flyctl launch`)
- [ ] Set environment variables in platform dashboard

### 2.2 Database & Cache Setup

- [ ] **PostgreSQL**: Ensure it's reachable from app, set `DATABASE_POOL_MAX=20`, `DATABASE_POOL_IDLE_TIMEOUT=30000` in production env
- [ ] **Monitor DB pool**: set `MONITOR_DB_POOL=true` in production to enable DB pool monitoring and alerts
- [ ] **Redis**: Test connection from app
  ```bash
  curl https://<staging-url>/api/health
  ```
  Should return `{ "status": "ok" }` if Redis is reachable.

### 2.3 Verify Core APIs in Staging

- [ ] **Status & health endpoints**
  ```bash
  curl https://<staging-url>/api/status
  curl https://<staging-url>/api/health
  curl https://<staging-url>/api/metrics
  ```

- [ ] **Cache invalidation on product changes**
  - Create a product
  - Verify `/api/products` cache key invalidated (check Redis if accessible)
  - Create an order with MPESA callback simulator
  - Verify cache invalidated again

- [ ] **Rate limiting**
  - Send 61+ requests to `/api/store/products` in 60s
  - Should see 429 (Too Many Requests) on 61st request

- [ ] **Payment integration (test mode)**
  - If using Stripe: set to test mode, use test card `4242 4242 4242 4242`
  - If using MPESA: use sandbox credentials, test callback webhook

### 2.4 Run Load Baseline & Analyze

- [ ] **Set GitHub secret `TEST_BASE_URL`**
  - In repo: Settings > Secrets and variables > Actions
  - Add `TEST_BASE_URL=https://<staging-url>`

- [ ] **Trigger k6 load test in CI**
  - Push a dummy commit or dispatch workflow manually
  - `.github/workflows/k6-load-test.yml` will run k6 baseline
  - Download JSON report and review:
    - p95 latency (target: < 500ms)
    - p99 latency (target: < 1000ms)
    - Error rate (target: < 0.1%)

- [ ] **Adjust DB pool settings if needed**
  - If p99 high or connection errors: increase `DATABASE_POOL_MAX` in production env
  - Re-deploy and re-run k6

### 2.5 Set Up Monitoring & Alerts

- [ ] **Sentry** (optional but recommended)
  - Create Sentry project for staging
  - Set `SENTRY_AUTH_TOKEN` in CI and `SENTRY_DSN` in app
  - Push a test event to verify capture

- [ ] **Prometheus metrics** (for ops)
  - Scrape `/api/metrics` endpoint every 30s
  - Track `nexa_db_pool_waiting_count` and `http_request_duration_seconds`
  - Set up alerting if DB pool waiting count > 20 for 5 min

- [ ] **Uptime monitoring**
  - Use Uptime Robot or similar to ping `/api/status` every 5 min
  - Alert if status check fails for 2+ consecutive checks

### 2.6 Security & Compliance Checks

- [ ] **HTTPS enabled** (automatic on Vercel, Railway, Fly)
- [ ] **CORS configured** properly for client-side API calls
- [ ] **Webhook secrets** set for payment callbacks
- [ ] **Admin email verified** (ADMIN_EMAIL set in env, only that user gets admin access)
- [ ] **Rate limiting tested** on key endpoints

---

## Stage 3: Pre-Production (1 week)

- [ ] **Real payment testing** (low-volume, real mode but with cancellations)
  - Place 5–10 real orders
  - Verify cash flow and payment settlement
  - Test refunds & cancellations

- [ ] **User acceptance testing (UAT)**
  - Invite 5–10 test users (store owners + customers)
  - Collect feedback on core flows
  - Fix critical UX issues

- [ ] **Data backup verification**
  - Ensure daily backups are enabled in your database provider
  - Test a point-in-time restore to confirm recovery works

- [ ] **Performance baseline in real conditions**
  - Run k6 load test against staging during US peak hours
  - Collect latency + error metrics
  - Adjust capacity planning if needed

---

## Stage 4: Production Launch (Day of)

### 4.1 Final Checks

- [ ] **Code freeze**: no commits 4 hours before launch
- [ ] **All secrets set** in production environment
- [ ] **Database backed up** (manual snapshot before deploy)
- [ ] **Monitoring dashboards ready** (Sentry, Prometheus, Uptime Robot)
- [ ] **On-call rotation assigned** (who handles incidents first 48h?)

### 4.2 Deploy to Production

**Vercel:**
- [ ] Promote from staging or merge to `main` → automatic deploy
- [ ] Monitor deployment logs in Vercel dashboard

**Railway / Fly / Self-hosted:**
- [ ] Use blue-green or canary deploy if available
- [ ] Verify app is responding: `curl https://nexamarketplace.com/api/status`

### 4.3 Post-Launch (First 24 hours)

- [ ] **Monitor error rate** (Sentry, logs)
  - Target: < 0.1% 5xx errors
  - If > 1%, rollback and investigate

- [ ] **Check database pool metrics** every 30 min
  - Waiting count should stay < 5
  - If trending up, scale pool or investigate slow queries

- [ ] **Monitor p95/p99 latency**
  - Homepage, product listing, checkout should be < 500ms p95
  - If degrading, check DB query performance or add caching

- [ ] **User-reported issues** (Slack, email)
  - Assign on-call to triage new issues
  - Hot-fix critical bugs; schedule non-critical for next sprint

### 4.4 Rollback Plan

**If critical issues found within 1 hour:**
```bash
# On Vercel: click "Rollback" in Deployments tab
# On Railway: select previous deployment and promote
# Self-hosted: restart previous container/VM image
```

**After 1 hour:**
- Treat as incident: assign war room, investigate root cause
- Parallel: prepare fix and test in staging
- Deploy fix to production once validated

---

## Post-Launch Maintenance (Ongoing)

- [ ] **Weekly**: Review Sentry error trends, fix top 3 issues
- [ ] **Weekly**: Check k6 load test results (if running automated)
- [ ] **Bi-weekly**: Review slow query logs, optimize if needed
- [ ] **Monthly**: Database backup recovery test, capacity planning review

---

## Key Files to Reference

- [STATUS.md](STATUS.md) — Build & reliability checklist
- [docs/DB_POOL.md](docs/DB_POOL.md) — DB tuning recommendations
- [lib/cache.js](lib/cache.js) — Cache invalidation logic
- [lib/circuitBreaker.js](lib/circuitBreaker.js) — Backpressure protection
- [.github/workflows/k6-load-test.yml](.github/workflows/k6-load-test.yml) — CI load testing

---

## Questions? Blockers?

- **DB connection issues**: Check `PGCONNECT_TIMEOUT`, `DATABASE_POOL_*` env vars
- **Redis unavailable**: Circuit breaker will serve stale cache or 503
- **Payment callbacks failing**: Verify webhook URL is public and HTTPS, secret matches
- **High latency**: Run k6 again with profiling, check DB query logs

**Start with Stage 1 (local smoke tests), then move to Staging. Once confident, proceed to Production.**
