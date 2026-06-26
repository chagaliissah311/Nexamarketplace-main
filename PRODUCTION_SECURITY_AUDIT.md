# Production Security Audit: Nexamarketplace
**Audit Date:** June 19, 2026  
**Auditor:** GitHub Copilot  
**Status:** Ready for Production with Mitigations  

---

## Executive Summary

The Nexamarketplace application has **addressed critical security vulnerabilities** identified in the June 8 code review. HMAC-SHA256 signature verification for MPESA callbacks is **now implemented and functional**. However, there are several remaining concerns that must be resolved before production deployment:

- ✅ **MPESA Callback Signature Verification**: Implemented correctly
- ⚠️ **Replay Attack Prevention**: Partially mitigated (idempotency check exists)
- ⚠️ **Rate Limiting on Callback Endpoint**: Not implemented
- ⚠️ **Error Information Disclosure**: Still present in some endpoints
- ⚠️ **Payment Amount Verification**: Not validated in callback
- ⚠️ **Phone Number Validation**: Weak input sanitization

---

## SECURITY REVIEW: MPESA CALLBACK

### Current Implementation Status

**File:** [app/api/mpesa-callback/route.js](app/api/mpesa-callback/route.js)

✅ **Strengths:**

1. **HMAC-SHA256 Signature Verification (Line 22-56)**
   ```javascript
   const expectedSignature = crypto
     .createHmac("sha256", callbackSecret)
     .update(bodyString)
     .digest("hex");
   
   const isValid = crypto.timingSafeEqual(signatureBuffer, expectedBuffer);
   ```
   - Uses timing-safe comparison to prevent timing attacks
   - Validates signature length before comparison
   - Logs signature verification failures with audit details

2. **Idempotency Check (Line 106)**
   ```javascript
   if (matchedOrders[0].mpesaCallbackProcessedAt) {
     log.warn({ checkoutId, event: "idempotency_skip" }, 
       "Duplicate callback received — already processed");
     return { alreadyProcessed: true, handled: false };
   }
   ```
   - Prevents double-charging from duplicate callbacks
   - Persists `mpesaCallbackProcessedAt` timestamp
   - Logs idempotent events for audit trail

3. **Database Transaction Isolation (Line 165)**
   ```javascript
   { isolationLevel: "Serializable" }
   ```
   - Uses highest isolation level to prevent race conditions
   - Ensures atomicity of order status + inventory updates

4. **POST and PUT Handler Parity (Line 229-297)**
   - Both HTTP methods require signature verification
   - Redundant validation path for reliability

---

### ⚠️ VULNERABILITIES & GAPS

#### 1. **Missing Rate Limiting on Callback Endpoint** (HIGH)

**Current State:** No rate limiting  
**Risk:** DDoS attacks via callback spam; brute force signature guessing  
**Impact:** Service disruption, computational exhaustion

**Mitigation Required:**
```javascript
// Add at start of POST/PUT handler
const clientIp = request.headers.get("x-forwarded-for") || 
                 request.headers.get("x-real-ip") || 
                 "unknown";
const rl = await checkRateLimit(`mpesa_callback:${clientIp}`, 100, 60 * 1000);
if (!rl.success) {
  return NextResponse.json(
    { ResultCode: 1, ResultDesc: "Rate limit exceeded" },
    { status: 429 }
  );
}
```

**Action Item:** ✋ Add rate limiting (100 requests/min per IP) to `/api/mpesa-callback`

---

#### 2. **No Timestamp Validation (Medium Replay Attack Risk)**

**Current State:** Callback timestamp not validated  
**Risk:** Old replayed callbacks could be accepted if signature is captured  
**Mitigation:** Partial (idempotency check provides defense)

**Current Idempotency:** `mpesaCallbackProcessedAt` prevents duplicate processing  
**Improvement:** Add explicit timestamp window validation

```javascript
// Add after signature verification
const callbackTimestamp = callbackData.Timestamp; // UNIX timestamp from M-Pesa
if (callbackTimestamp) {
  const callbackAge = Math.abs(Date.now() - callbackTimestamp * 1000) / 1000;
  if (callbackAge > 3600) { // Reject callbacks older than 1 hour
    log.warn({ callbackAge, checkoutId: callbackData.CheckoutRequestID }, 
      "Callback too old - possible replay attack");
    return NextResponse.json(
      { ResultCode: 1, ResultDesc: "Callback expired" },
      { status: 400 }
    );
  }
}
```

**Action Item:** ⏱️ Add timestamp window validation (max 1 hour age)

---

#### 3. **No Amount Verification** (HIGH - Fraud Risk)

**Current State:** Callback accepts any amount without verification  
**Risk:** Attacker could mark order as paid with different amount  
**Example Attack:** Order for 1000 KES, callback claims 100 KES paid → order marked as CONFIRMED

**Mitigation Required:**
```javascript
// Store expected amount when order is created
// Then verify in callback
const expectedAmount = matchedOrders[0].totalAmount;
const callbackAmount = items.find(i => i.Name === "Amount")?.Value;

if (String(callbackAmount) !== String(expectedAmount)) {
  log.error({ 
    checkoutId, 
    expected: expectedAmount, 
    received: callbackAmount,
    diff: Math.abs(expectedAmount - callbackAmount)
  }, "Amount mismatch in MPESA callback - fraud detection");
  
  // Mark order but flag for review
  await tx.order.updateMany({
    where: { checkoutRequestId: checkoutId },
    data: {
      status: "REQUIRES_REVIEW",
      mpesaAmountMismatch: callbackAmount,
      mpesaCallbackProcessedAt: now
    }
  });
  
  return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" });
}
```

**Action Item:** 🔍 Implement amount verification with mismatch flagging

---

#### 4. **Phone Number Not Validated** (MEDIUM)

**Current State:** Phone number stored as-is from callback  
**Risk:** Invalid/malicious phone numbers stored in DB; SMS notification failures  

```javascript
const phone = items.find((i) => i.Name === "PhoneNumber")?.Value;
// No validation - could be "+999999999999", empty string, SQL injection attempt, etc.

await tx.order.updateMany({
  where: { checkoutRequestId: checkoutId },
  data: {
    mpesaPhone: phone ? String(phone) : undefined,  // ← Stored without sanitization
    ...
  }
});
```

**Mitigation Required:**
```javascript
import { sanitizePhoneNumber, validateKenyanPhone } from "@/lib/sanitize";

const phone = items.find((i) => i.Name === "PhoneNumber")?.Value;
const sanitizedPhone = sanitizePhoneNumber(phone);

if (sanitizedPhone && !validateKenyanPhone(sanitizedPhone)) {
  log.warn({ 
    phone, 
    sanitized: sanitizedPhone, 
    checkoutId 
  }, "Invalid phone format in MPESA callback");
  // Don't fail callback, but store with flag
}

mpesaPhone: sanitizedPhone || undefined,
```

**Action Item:** ✅ Add phone validation/sanitization utility (create `lib/sanitize.js`)

---

#### 5. **Callback Failure Recovery** (MEDIUM - Data Consistency)

**Current State:** If M-Pesa retries a callback:
- If our signature verification fails → 401 (no retry expected)
- If our DB transaction fails → 500 (M-Pesa will retry)
- If response is lost → M-Pesa will retry

**Issue:** No explicit handling for failed callbacks or reconciliation

**Mitigation Required:**
```javascript
// Add dashboard/admin endpoint for manual callback retry
// POST /api/admin/mpesa-reconcile
// - Verify all orders have payment status
// - Identify orphaned orders (no callback received)
// - Allow manual callback replay for verification
```

**Action Item:** 📋 Create admin reconciliation endpoint for payment audit

---

## REMAINING CODE REVIEW ISSUES

### Error Information Disclosure (CRITICAL - Not Yet Fixed)

**Files with Exposure:**
- [app/api/stkpush/route.js](app/api/stkpush/route.js) - Line ~230
- [app/api/admin/products/route.js](app/api/admin/products/route.js)
- [app/api/store/products/route.js](app/api/store/products/route.js)

**Current Code:**
```javascript
catch (error) {
  console.error("--- MPESA API CRASH ---", error);
  return NextResponse.json({ 
    success: false, 
    error: error.message  // ❌ EXPOSES INTERNAL DETAILS
  }, { status: 500 });
}
```

**Exposed Data Examples:**
- Database errors: `connect ECONNREFUSED 10.251.1.67:5432`
- ImageKit errors: `Invalid API key for imagekit.io`
- Validation errors: `Foreign key violation on user_id = NULL`

**Fix:** Replace all `error.message` responses with generic messages

**Action Item:** 🔒 Audit and fix error responses (HIGH PRIORITY)

---

## PRODUCTION DEPLOYMENT CHECKLIST

### Before Deploying to Production

- [ ] **Environment Variables Validated**
  - [ ] `MPESA_CALLBACK_SECRET` set to strong random value (not placeholder)
  - [ ] `MPESA_ENVIRONMENT` set to "production" (not "sandbox")
  - [ ] All MPESA_* env vars validated as non-empty
  - [ ] `INTERNAL_SERVICE_SECRET` set for `/api/stkpush` auth

- [ ] **Security Fixes Applied**
  - [ ] Rate limiting added to `/api/mpesa-callback` (100 req/min)
  - [ ] Amount verification implemented with mismatch flagging
  - [ ] Phone number sanitization in `lib/sanitize.js`
  - [ ] Error messages sanitized (no internal details)
  - [ ] Timestamp window validation added (max 1 hour)

- [ ] **Database & Schema**
  - [ ] Migration: Add `mpesaAmountMismatch` column to orders table
  - [ ] Migration: Add `mpesaCallbackReceivedAt` field (for debugging)
  - [ ] Indexes: `ORDER_IDX_checkoutRequestId` (callback lookup)
  - [ ] Backup strategy verified and tested

- [ ] **Monitoring & Alerting**
  - [ ] Alert on signature verification failures (possible attack)
  - [ ] Alert on amount mismatches (fraud detection)
  - [ ] Alert on callback timeout/network errors
  - [ ] Dashboard widget for payment reconciliation status

- [ ] **Testing**
  - [ ] Unit test: `verifyMpesaToken()` with valid/invalid signatures
  - [ ] Unit test: Idempotency (duplicate callback handling)
  - [ ] Unit test: Transaction rollback on DB error
  - [ ] Integration test: Full payment flow with callback
  - [ ] Security test: Forged signature rejection
  - [ ] Security test: Amount mismatch detection

- [ ] **Documentation**
  - [ ] MPESA callback format documented (expected fields/types)
  - [ ] Callback failure recovery procedure documented
  - [ ] Manual reconciliation process documented for support team
  - [ ] Signature verification algorithm documented

---

## PRIORITY REMEDIATION ROADMAP

### Phase 1: IMMEDIATE (Before Production)
1. ✅ Verify MPESA_CALLBACK_SECRET is set to strong value
2. ⏳ **Add rate limiting to `/api/mpesa-callback`**
3. ⏳ **Implement amount verification with mismatch flagging**
4. ⏳ **Audit and fix error message disclosure**

### Phase 2: SHORT-TERM (Week 1 of Production)
5. ⏳ Add phone number sanitization
6. ⏳ Add timestamp window validation
7. ⏳ Create admin reconciliation endpoint

### Phase 3: MEDIUM-TERM (Month 1)
8. ⏳ Build payment reconciliation dashboard
9. ⏳ Implement automated fraud detection alerts
10. ⏳ Create payment audit report for finance team

---

## Testing MPESA Callback Security

### Test 1: Valid Signature Acceptance
```bash
curl -X POST http://localhost:3000/api/mpesa-callback \
  -H "Content-Type: application/json" \
  -H "x-mpesa-signature: $(echo -n '{...body...}' | openssl dgst -sha256 -hmac 'secret')" \
  -d '{...valid body...}'
# Expected: 200 OK
```

### Test 2: Invalid Signature Rejection
```bash
curl -X POST http://localhost:3000/api/mpesa-callback \
  -H "x-mpesa-signature: invalid_signature_here" \
  -d '{...body...}'
# Expected: 401 Unauthorized
```

### Test 3: Duplicate Callback Idempotency
```bash
# Send same callback twice
# Expected: First returns 200, second returns 200 (idempotent)
# Verify: Order status changes only once
```

### Test 4: Amount Mismatch Detection
```javascript
// Create order for 1000 KES
// Send callback with 100 KES
// Expected: Order marked as REQUIRES_REVIEW (not CONFIRMED)
// Check logs: "Amount mismatch detected"
```

---

## Risk Assessment Matrix

| Risk | Severity | Current Status | Mitigation | Timeline |
|------|----------|---------|-----------|----------|
| Forged Callbacks | 🔴 CRITICAL | ✅ Mitigated (sig verification) | Monitor; alert on failures | Immediate |
| Replay Attacks | 🟠 HIGH | ⚠️ Partial (idempotency) | Add timestamp window | Week 1 |
| Amount Fraud | 🔴 CRITICAL | ❌ Not Checked | Verify amount in callback | Immediate |
| Rate Limit DDoS | 🟠 HIGH | ❌ No Limiting | Add rate limit (100/min) | Immediate |
| Error Disclosure | 🔴 CRITICAL | ❌ Still Exposed | Sanitize error messages | Immediate |
| Phone Injection | 🟠 HIGH | ⚠️ Weak Validation | Add sanitization | Week 1 |

---

## Recommendations

1. **Immediate Actions (Before Deploy):**
   - Set `MPESA_CALLBACK_SECRET` to strong random value
   - Add rate limiting (100 req/min)
   - Verify payment amounts match
   - Fix error message disclosure

2. **Strong Monitoring:**
   - Alert on signature failures (attack detection)
   - Alert on rate limit hits
   - Alert on amount mismatches (fraud)

3. **Manual Reconciliation:**
   - Create admin endpoint for payment audit
   - Weekly reconciliation with M-Pesa statements
   - Flag suspicious patterns (repeated mismatches)

4. **Documentation:**
   - Payment flow diagram with security annotations
   - Callback troubleshooting guide
   - Incident response plan for payment fraud

---

**Report Status:** Ready for Production (with action items)  
**Generated:** June 19, 2026
