# Observable Progress Tracker — Cache/Rate-Limit/Query Pass

## Completed
- lib/redisClient.js: Upstash Redis singleton
- lib/redisRateLimiter.js: distributed rate limit with fallback
- lib/logger.js + lib/sentry.js + lib/metrics.js
- app/api/order/[id]/invoice/route.js: instrumented

## In Progress
- app/api/admin/orders/route.js: pagination + Redis cache + rate limit
- app/api/products/route.js: pagination + Redis cache + rate limit
- app/api/homepage/route.js: cache headers + stale-while-revalidate
- app/store/orders/page.jsx: useRef guard on fetch
- components/Footer.jsx: fetch only on mount
- app/api/admin/products/route.js: paginate GET

## Pending
- Add @@index to Order(storeId, userId, status, checkoutRequestId)
- Add @@index to Product(storeId, category, isAvailable)
- Add @@index to Review(productId), Favorite(userId), Notification(userId)
- Sweep all GET list routes for pagination/cache
