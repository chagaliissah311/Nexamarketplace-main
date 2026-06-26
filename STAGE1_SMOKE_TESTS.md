# Stage 1: Local Smoke Tests (30–60 min)

## ✅ Prerequisites Confirmed
- [x] `npm run dev` is running on http://localhost:3000
- [x] Homepage loads (200 status)
- [x] Database connected (PostgreSQL/Neon)
- [x] Redis available (Upstash)
- [x] Clerk authentication ready
- [x] All env vars loaded

---

## Manual Smoke Tests (Do These Now)

### Test 1: Homepage & Navigation (5 min)
- [ ] Open http://localhost:3000 in browser
- [ ] Verify homepage loads with product cards
- [ ] Click "Explore" or browse products
- [ ] Verify product grid displays correctly
- [ ] Check that navigation bar works (cart, auth, search)

### Test 2: User Authentication (5 min)
- [ ] Click "Sign In" button
- [ ] Complete Clerk sign-up with test email (e.g., test@example.com)
- [ ] Verify redirect back to homepage
- [ ] Click user menu and verify profile link works
- [ ] Click "Sign Out"

### Test 3: Create a Test Store (10 min)
- [ ] Sign in again
- [ ] Click "Create Store" or "Become a Seller"
- [ ] Fill in store details:
  - Store Name: `Test Store 2024`
  - Description: `My test store for smoke testing`
  - Category: Select any (e.g., Electronics)
- [ ] Submit & verify success message
- [ ] Verify store appears in dashboard

### Test 4: Create a Test Product (10 min)
- [ ] In store dashboard, click "Add Product"
- [ ] Fill in product details:
  - Name: `Test Product $9.99`
  - Description: `A test product for verifying cache invalidation`
  - Price: `9.99`
  - Stock: `50`
  - Category: Select from dropdown
- [ ] Upload a test image (or use placeholder)
- [ ] Save product
- [ ] Verify product appears in store listing
- [ ] Verify product appears in `/explore` public search (may take 5–10s for Algolia indexing)

### Test 5: Cart & Checkout Flow (10 min)
- [ ] Open the test product page
- [ ] Click "Add to Cart"
- [ ] Verify cart badge updates (shows item count)
- [ ] Navigate to cart page
- [ ] Verify product is in cart with correct price
- [ ] Click "Checkout"
- [ ] **STOP HERE** (don't complete payment)
- [ ] Verify checkout page loads with:
  - Shipping address fields
  - Payment method selector
  - Order summary

### Test 6: Order & Payment Callback (Optional, 10 min)
- [ ] Complete checkout with M-Pesa test credentials
  - Use test phone: `254140246624` (from .env)
  - Or use any valid Safaricom format
- [ ] Verify payment callback is received (check server logs for 200 response)
- [ ] Check order status in dashboard (should show "Pending" or "Paid")

### Test 7: Admin Access (5 min)
- [ ] Navigate to `/admin` dashboard
- [ ] Verify only admin users can access (requires ADMIN role in DB)
- [ ] If access denied, you may need to manually set admin role in DB:
  ```sql
  UPDATE "User" SET role = 'ADMIN' WHERE email = 'your-email@example.com';
  ```

### Test 8: Cache Invalidation (5 min)
- [ ] In store dashboard, edit the test product (change price or stock)
- [ ] Save changes
- [ ] Go back to product page and refresh (browser)
- [ ] Verify price/stock updated immediately (cache invalidated)
- [ ] Check server logs for cache invalidation calls:
  ```
  [cache] Invalidating cache:products:keys
  [cache] Invalidating cache:store-products:<storeId>:keys
  ```

### Test 9: Rate Limiting (5 min)
- [ ] Open browser DevTools > Network tab
- [ ] Repeatedly click "Add to Cart" (10+ rapid clicks)
- [ ] After ~60 requests in 60s, should see 429 (Too Many Requests)
- [ ] Wait 60s and try again (should work)

### Test 10: API Endpoints (5 min)
- [ ] Open http://localhost:3000/api/status in new tab
  - Should return: `{ "status": "ok", "uptime": ..., "timestamp": ... }`
- [ ] Open http://localhost:3000/api/metrics in new tab
  - Should return Prometheus metrics (pool stats, uptime, memory)
- [ ] Open http://localhost:3000/api/health in new tab
  - Should return minimal health check

---

## Common Issues & Fixes

### "Database connection failed"
**Fix**: Check `DATABASE_URL` in `.env` is correct and reachable:
```bash
npx prisma db push  # Sync schema
npx prisma migrate deploy  # Apply migrations
```

### "Clerk not loading"
**Fix**: Clear browser cache and local storage:
```javascript
// In browser console:
localStorage.clear()
sessionStorage.clear()
// Refresh page
```

### "Products not appearing in search"
**Fix**: Algolia indexing can take 5–10s:
```bash
curl http://localhost:3000/api/algolia/sync  # (if endpoint exists)
```
Or just wait a few seconds and refresh.

### "Cache not invalidating"
**Fix**: Check Redis connection in server logs:
```bash
# Look for errors like:
# [redis] Failed to connect: Connection refused
# [redis] Invalidated cache:products:keys
```
Verify `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` in `.env`.

### "Port 3000 already in use"
**Fix**: Kill the process and restart:
```bash
taskkill /PID <PID> /F  # Windows
lsof -i :3000 | grep LISTEN | awk '{print $2}' | xargs kill -9  # Mac/Linux
npm run dev
```

---

## Success Criteria

✅ **All 10 tests pass** = Stage 1 complete!

- [ ] Homepage loads & navigation works
- [ ] Auth (sign up, sign in, sign out) works
- [ ] Store creation succeeds
- [ ] Product creation succeeds
- [ ] Cart & checkout flow works (partial)
- [ ] Payment callback processed (optional)
- [ ] Admin dashboard accessible
- [ ] Cache invalidation triggers on product update
- [ ] Rate limiting enforced after 60 requests/min
- [ ] `/api/status`, `/api/metrics`, `/api/health` return 200

---

## Next Steps

Once all 10 tests pass:
1. **Commit your changes** (if any test data to preserve)
2. **Push to a `stage-1-validated` branch** (optional)
3. **Move to Stage 2**: Deploy to staging environment (Vercel/Railway)

---

## Notes

- Keep the dev server running (`npm run dev`) throughout testing
- Open DevTools (F12) to monitor Network & Console for errors
- Save server logs if you encounter issues (for debugging)
- Test on both **desktop** and **mobile** (use DevTools responsive mode) if possible
- Record timings (e.g., "product page load: 2.3s") for baseline comparison

---

## Troubleshooting Log

```
Time: 2026-06-18
Tests Started: 13:25 UTC
```

### Issues Encountered:
(Add any issues and resolutions here)

---

**Total Time Expected**: 30–60 min  
**Start Time**: ___  
**End Time**: ___  
**Status**: ⏳ In Progress
