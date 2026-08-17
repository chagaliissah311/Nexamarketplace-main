# Post-Deploy Verification
**Purpose:** Validate production health after deployment  
**Run:** Immediately after deploy, then monitor for 24 hours

## Pre-Checks
- [ ] Deployment completed without errors
- [ ] All workers/processes are running
- [ ] Domain DNS propagated to new deployment

## 1. Health Check

```bash
curl -s https://<your-domain>/api/status | jq .
```
Expected: `{ "status": "ok", ... }` with HTTP 200

```bash
curl -s https://<your-domain>/api/admin-health -H "Authorization: Bearer <admin-token>" | jq .
```
Expected: `database.status == "up"`, `schema.status == "ok"`, HTTP 200

## 2. M-Pesa Callback Signature Test

```bash
# 2a. Missing signature should return 401
curl -s -X POST https://<your-domain>/api/mpesa-callback \
  -H "Content-Type: application/json" \
  -d '{"Body":{"stkCallback":{"CheckoutRequestID":"TEST","ResultCode":"0"}}}' \
  -w "\nHTTP Status: %{http_code}\n"
```
Expected: HTTP 401, `ResultCode: 1`, `ResultDesc: Missing signature`

```bash
# 2b. Invalid signature should return 401
curl -s -X POST https://<your-domain>/api/mpesa-callback \
  -H "Content-Type: application/json" \
  -H "x-mpesa-signature: invalid" \
  -d '{"Body":{"stkCallback":{"CheckoutRequestID":"TEST","ResultCode":"0"}}}' \
  -w "\nHTTP Status: %{http_code}\n"
```
Expected: HTTP 401, `ResultCode: 1`, `ResultDesc: Invalid signature`

## 3. Rate Limit Test

```bash
# Send 101 requests in 1 minute to /api/mpesa-callback
for i in $(seq 1 101); do
  curl -s -o /dev/null -w "%{http_code}\n" -X POST https://<your-domain>/api/mpesa-callback \
    -H "Content-Type: application/json" \
    -H "x-mpesa-signature: $(echo -n '{}' | openssl dgst -sha256 -hmac "$MPESA_CALLBACK_SECRET" | awk '{print $NF}')" \
    -d '{"Body":{"stkCallback":{"CheckoutRequestID":"TEST","ResultCode":"0"}}}'
done
```
Expected: Request 101 returns HTTP 429

## 4. Error Sanitization Test

```bash
# Trigger a 404 on a protected endpoint
curl -s https://<your-domain>/api/admin/orders \
  -w "\nHTTP Status: %{http_code}\n"
```
Expected: HTTP 401, error message does NOT contain "Prisma", "postgresql", "table", "column", or stack traces

```bash
# Trigger a validation error
curl -s -X POST https://<your-domain>/api/order \
  -H "Content-Type: application/json" \
  -d '{}' \
  -w "\nHTTP Status: %{http_code}\n"
```
Expected: HTTP 400/401, clean error message

## 5. Critical Flow Smoke Tests

### 5a. Order Creation
```bash
# Requires auth token
curl -s -X POST https://<your-domain>/api/order \
  -H "Authorization: Bearer <user-token>" \
  -H "Content-Type: application/json" \
  -d '{"items":[],"paymentMethod":"MPESA"}' \
  -w "\nHTTP Status: %{http_code}\n"
```
Expected: HTTP 400 (invalid items), NOT 500 with stack trace

### 5b. M-Pesa Callback Processing
```bash
# Verify idempotency: replay same callback twice
curl -s -X POST https://<your-domain>/api/mpesa-callback \
  -H "Content-Type: application/json" \
  -H "x-mpesa-signature: <valid-signature>" \
  -d '<valid-callback-body>' \
  -w "\nHTTP Status: %{http_code}\n"
```
Expected: First call HTTP 200, second call HTTP 200 with duplicate handled

### 5c. Dispute Creation
```bash
curl -s -X POST https://<your-domain>/api/disputes \
  -H "Authorization: Bearer <user-token>" \
  -H "Content-Type: application/json" \
  -d '{"orderId":"<order-id>","reason":"Test dispute"}' \
  -w "\nHTTP Status: %{http_code}\n"
```
Expected: HTTP 201 with dispute created

## 6. Monitoring / Logs

Check the following in your logging platform (Sentry, Datadog, etc.):

- [ ] No `MPESA_CALLBACK_SECRET not configured` warnings
- [ ] No `Signature verification failed` spikes (>5 in 5 min = attack)
- [ ] No `Amount mismatch` fraud alerts
- [ ] No unhandled promise rejections
- [ ] No `Database operation failed` cascading errors
- [ ] `admin-health` returning 200 consistently

## 7. Performance Baseline

```bash
# Simple latency check
time curl -s https://<your-domain>/api/products > /dev/null
```
Expected: < 500ms for cached response

```bash
# Check static page generation
curl -s https://<your-domain>/ | head -c 100
```
Expected: HTML response with correct content

## 8. Security Headers

```bash
curl -sI https://<your-domain>/ | grep -E "X-Frame-Options|X-Content-Type-Options|Strict-Transport-Security"
```
Expected headers present:
- `X-Frame-Options: DENY`
- `X-Content-Type-Options: nosniff`
- `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload`

## 9. Rollback Readiness

- [ ] Previous release tag identified: `git tag --sort=-version:refname | head -5`
- [ ] Database migration rollback command ready
- [ ] On-call engineer available for 1 hour post-deploy

## Incident Response

If any check fails:
1. **Immediate:** Do NOT roll back automatically. Investigate logs first.
2. **5 min:** Check Sentry for error spikes
3. **15 min:** If root cause is code-related, prepare hotfix
4. **30 min:** If unresolved, execute rollback plan

## Sign-Off

- [ ] All checks passed
- [ ] Monitoring dashboards reviewed
- [ ] On-call handoff complete

**Verified by:** _______________  
**Date/Time:** _______________  
**Deployment version:** _______________
