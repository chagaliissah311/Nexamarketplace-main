# WEEK 2 Database Optimization - Execution Checklist

**Start Time**: ___________
**End Time**: ___________

## ✅ PRE-DEPLOYMENT PHASE (30 minutes)

### Review & Understanding
- [ ] Read `WEEK2_COMPLETE.md` (executive summary)
- [ ] Read `WEEK2_QUICK_REFERENCE.md` (quick start)
- [ ] Review `EXAMPLE_API_ROUTE_MIGRATIONS.md` (understand patterns)
- [ ] Review `lib/queries.js` comments (understand functions)

### Backup & Safety
- [ ] **CRITICAL**: Create database backup
  ```bash
  pg_dump $DATABASE_URL > production-backup-$(date +%Y%m%d-%H%M%S).sql
  ```
- [ ] Verify backup file size (should be > 1MB)
- [ ] Test on staging environment FIRST

### Environment Setup
- [ ] Verify `.env` has connection pool settings:
  ```
  DATABASE_CONNECTION_POOL_SIZE=20
  DATABASE_CONNECTION_TIMEOUT=10000
  DATABASE_STATEMENT_CACHE_SIZE=200
  ```
- [ ] Verify `.env.production` also has these settings
- [ ] Commit `.env` changes if needed

---

## 🚀 DEPLOYMENT PHASE (1-2 hours)

### Step 1: Deploy Database Indexes (5 minutes)

**On Staging First:**
- [ ] Copy updated `prisma/schema.prisma` to staging
- [ ] Copy updated `lib/prisma.js` to staging
- [ ] Copy updated `.env` to staging
- [ ] Run migration:
  ```bash
  cd /path/to/nexamarketplace-main
  npx prisma migrate deploy
  # Or for dev: npx prisma migrate dev --name add_performance_indexes
  ```
- [ ] Verify migration succeeded (no errors)

**Then Production:**
- [ ] Same as staging
- [ ] Monitor for errors

### Step 2: Verify Indexes (5 minutes)

**Run verification:**
```bash
# Option 1: Use verification script
bash scripts/verify-indexes.sh

# Option 2: Manual verification
psql $DATABASE_URL -c "SELECT schemaname, tablename, indexname FROM pg_stat_user_indexes ORDER BY tablename;"
```

**Expected Output:**
- [ ] See all 26 new indexes listed
- [ ] No errors in output
- [ ] Verify Order has 8 indexes (4 original + 4 new)

### Step 3: Deploy Code Changes (20 minutes)

**Deploy these files:**
- [ ] `lib/queries.js` - New query functions (REQUIRED)
- [ ] `lib/prisma.js` - Updated connection pool config (REQUIRED)
- [ ] `.env` - Connection pool settings (REQUIRED)
- [ ] `loadtest-database.js` - Load test script (OPTIONAL)
- [ ] All documentation files (OPTIONAL)

**Deployment steps:**
```bash
# Commit changes
git add lib/queries.js lib/prisma.js .env
git commit -m "feat: WEEK2 database optimization with 26 indexes and optimized queries"

# Push to Vercel
git push origin main

# Wait for Vercel deployment to complete
# Monitor: https://vercel.com/nexamarketplace-main
```

- [ ] Vercel build completes successfully
- [ ] No deployment errors
- [ ] Production site still accessible

### Step 4: Basic API Testing (10 minutes)

**Test these endpoints in production:**

1. **Browse Products**
   - [ ] Open: `https://nexamarketplace-main.vercel.app/shop`
   - [ ] Page loads normally
   - [ ] Check DevTools Network: response time should be < 1 second
   - [ ] No console errors

2. **User Order History**
   - [ ] Login to account
   - [ ] Go to "My Orders" page
   - [ ] Orders load normally
   - [ ] Response time < 1 second

3. **Product Details**
   - [ ] Click on any product
   - [ ] Page loads with ratings/reviews
   - [ ] Response time < 1 second
   - [ ] No errors

4. **Store Page**
   - [ ] Visit any store page
   - [ ] Products load normally
   - [ ] Response time < 1 second

- [ ] All manual tests pass
- [ ] No visible errors in browser console
- [ ] All pages responsive

---

## 🔄 ROUTE MIGRATION PHASE (2-6 hours)

### Priority 1: High-Impact Routes (1-2 hours)

Update these critical routes to use optimized queries:

#### Route 1: Order History API
**File**: `app/api/orders/history/route.js` (or your path)
```javascript
// ADD at top:
import { getUserOrdersWithItems } from '@/lib/queries';

// REPLACE the order fetching code with:
const orders = await getUserOrdersWithItems(userId, page, limit);
```

- [ ] Updated API route
- [ ] Tested endpoint manually
- [ ] Verified response time improved
- [ ] No missing fields in response

#### Route 2: Product Browsing API
**File**: `app/api/products/route.js`
```javascript
// ADD at top:
import { getProductsByCategory } from '@/lib/queries';

// REPLACE product fetching with:
const products = await getProductsByCategory(category, true, limit);
```

- [ ] Updated API route
- [ ] Tested endpoint manually
- [ ] Verified response time improved
- [ ] Categories filter working

#### Route 3: Product Details API
**File**: `app/api/products/[id]/route.js`
```javascript
// ADD at top:
import { getProductWithDetails } from '@/lib/queries';

// REPLACE product fetching with:
const product = await getProductWithDetails(productId);
```

- [ ] Updated API route
- [ ] Tested with real product ID
- [ ] Ratings and reviews loading
- [ ] Response time improved

### Priority 2: Medium-Impact Routes (1-2 hours)

Update these important routes:

#### Route 4: Conversations API
```javascript
import { getUserConversations } from '@/lib/queries';
const conversations = await getUserConversations(userId, page, limit);
```
- [ ] Updated and tested

#### Route 5: Store Dashboard API
```javascript
import { getStoreDashboard } from '@/lib/queries';
const dashboard = await getStoreDashboard(storeId);
```
- [ ] Updated and tested

#### Route 6: Notifications API
```javascript
import { getUserUnreadNotifications } from '@/lib/queries';
const notifications = await getUserUnreadNotifications(userId, limit);
```
- [ ] Updated and tested

### Priority 3: Remaining Routes (1-2 hours)

Update all other routes that fetch related data:
- [ ] Cart endpoints
- [ ] Favorites endpoints
- [ ] Reviews endpoints
- [ ] Store listing endpoints
- [ ] Payment history endpoints

---

## 📊 TESTING & VALIDATION PHASE (1 hour)

### Performance Testing

**Run Load Test:**
```bash
# Install k6 if needed
npm install -g k6

# Run basic test
k6 run loadtest-database.js

# Or with custom settings
k6 run loadtest-database.js \
  -e BASE_URL=https://nexamarketplace-main.vercel.app \
  --vus 50 \
  --duration 2m
```

**Expected Results:**
- [ ] P95 response time < 500ms ✓
- [ ] P99 response time < 1000ms ✓
- [ ] Error rate < 1% ✓
- [ ] Throughput > 20 req/sec ✓

**If Results Don't Meet Targets:**
- [ ] Check if query functions are being used
- [ ] Verify indexes were created
- [ ] Run `EXPLAIN ANALYZE` on slow queries
- [ ] Check connection pool configuration

### Database Metrics Validation

**Check Index Usage:**
```bash
psql $DATABASE_URL -c "
SELECT schemaname, tablename, indexname, idx_scan
FROM pg_stat_user_indexes
WHERE idx_scan > 0
ORDER BY idx_scan DESC;
"
```

- [ ] All new indexes show scan count > 0
- [ ] No index showing 0 scans (indicates unused)

**Check Connection Pool:**
```bash
psql $DATABASE_URL -c "SELECT count(*) FROM pg_stat_activity;"
```

- [ ] Connection count should be ~20 (not 100+)
- [ ] No hanging connections

**Check for Slow Queries:**
```bash
psql $DATABASE_URL -c "
SELECT query, mean_exec_time, calls
FROM pg_stat_statements
ORDER BY mean_exec_time DESC
LIMIT 10;
"
```

- [ ] Top queries should be < 100ms average
- [ ] No queries > 1000ms

### Error Rate Monitoring

- [ ] Error rate in production < 1%
- [ ] No new errors in error logs
- [ ] Sentry/monitoring shows stable errors

### Response Time Comparison

Before → After Verification:
- [ ] Browse Products: 1500ms → < 500ms (✓ if improved)
- [ ] Order History: 2000ms → < 500ms (✓ if improved)
- [ ] Product Details: 1200ms → < 500ms (✓ if improved)
- [ ] Store Dashboard: 1800ms → < 700ms (✓ if improved)

---

## 📈 MONITORING SETUP (30 minutes)

### Add Health Check Endpoint

Create `app/api/health/db/route.js`:
```javascript
import { checkDatabaseHealth } from '@/lib/queries';

export async function GET() {
  const health = await checkDatabaseHealth();
  return Response.json(health, {
    status: health.status === 'healthy' ? 200 : 503
  });
}
```

- [ ] Health endpoint created
- [ ] Test it: `curl https://your-site/api/health/db`
- [ ] Returns healthy status

### Set Up Monitoring Alerts

- [ ] Monitor response times in Sentry/Vercel Analytics
- [ ] Alert if p95 > 500ms
- [ ] Alert if error rate > 1%
- [ ] Alert if database response > 100ms

### Document Baseline Metrics

Record these numbers for future reference:
- [ ] Avg response time: ___________ ms
- [ ] P95 response time: ___________ ms
- [ ] Error rate: ___________ %
- [ ] Concurrent users (test): ___________ 
- [ ] Queries per page load: ___________
- [ ] Database connections used: ___________

---

## 🎯 POST-DEPLOYMENT PHASE (Ongoing)

### Day 1: Close Monitoring
- [ ] Monitor error logs continuously
- [ ] Watch response times hourly
- [ ] Check database connection usage
- [ ] Have rollback plan ready

### Day 2-3: Observe Patterns
- [ ] Monitor during peak usage hours
- [ ] Verify improvements maintained
- [ ] Check for any slow queries
- [ ] Review database logs

### End of Week: Assessment
- [ ] Calculate actual performance improvements
- [ ] Document lessons learned
- [ ] Update team on results
- [ ] Plan next optimization phase

### Ongoing Maintenance
- [ ] Weekly: Review slow queries
- [ ] Weekly: Check index fragmentation
- [ ] Monthly: Rebuild fragmented indexes
- [ ] Monthly: Analyze table statistics

---

## ✅ SIGN-OFF CHECKLIST

**Complete when all items above are done:**

- [ ] All 26 indexes created and verified
- [ ] Code deployed to production
- [ ] Manual API tests passed
- [ ] Load test passed (p95 < 500ms)
- [ ] Error rate < 1%
- [ ] Response times improved 3-5x
- [ ] Database metrics healthy
- [ ] Monitoring alerts configured
- [ ] Team trained on new query functions
- [ ] Documentation updated
- [ ] Rollback plan ready

---

## 🆘 TROUBLESHOOTING QUICK REFERENCE

### Problem: Indexes not created
```bash
# Check what happened
npx prisma migrate status

# Reset and retry (WARNING: on dev only!)
npx prisma migrate resolve --rolled-back "add_performance_indexes"
npx prisma migrate deploy
```

### Problem: Queries still slow
1. Verify query uses optimized function
2. Check index with: `EXPLAIN ANALYZE SELECT ...`
3. Run: `ANALYZE;` to update statistics

### Problem: Connection pool exhausted
1. Reduce pool size in `.env`
2. Check for long-running queries
3. Monitor with: `SELECT * FROM pg_stat_activity;`

### Problem: Need to rollback
1. Keep indexes (they're safe)
2. Revert API code: `git checkout app/api/*/route.js`
3. Redeploy

---

## 📞 Support

**Questions?** Check:
1. `WEEK2_QUICK_REFERENCE.md` - Quick answers
2. `WEEK2_DATABASE_OPTIMIZATION.md` - Detailed guide
3. `EXAMPLE_API_ROUTE_MIGRATIONS.md` - Code examples
4. `lib/queries.js` - Function documentation

---

## ⏱️ TIME TRACKING

| Phase | Planned | Actual | Status |
|-------|---------|--------|--------|
| Pre-Deployment | 30 min | ___ min | ⬜ |
| Deploy Indexes | 5 min | ___ min | ⬜ |
| Verify Indexes | 5 min | ___ min | ⬜ |
| Deploy Code | 20 min | ___ min | ⬜ |
| Basic Testing | 10 min | ___ min | ⬜ |
| Route Migration | 3 hours | ___ min | ⬜ |
| Load Testing | 1 hour | ___ min | ⬜ |
| Monitoring Setup | 30 min | ___ min | ⬜ |
| **TOTAL** | **5.5 hours** | ___ hours | ⬜ |

---

**Status**: READY TO EXECUTE

**Questions Before Starting?** Contact DevOps team
**Expected Completion Time**: 5-6 hours
**Rollback Time**: < 30 minutes if needed

---

**Deployment Date**: ___________
**Deployed By**: ___________
**Verified By**: ___________
