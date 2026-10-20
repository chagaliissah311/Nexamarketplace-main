# Production Readiness Assessment: Payment & Rental Logic
**Date:** June 19, 2026  
**Assessment Scope:** Rental lifecycle, non-payment handling, order fulfillment, payment edge cases  
**Status:** BLOCKERS IDENTIFIED  

---

## Executive Summary

The Nexamarketplace application has functional rental and payment logic, but **several critical business logic gaps must be resolved before production deployment**:

- ✅ Rental viewing fee structure is implemented
- ✅ MPESA callback signature verification is working
- ⚠️ **Payment timeout/expiration not implemented** — orders can remain in "VIEWING_SCHEDULED" indefinitely
- ⚠️ **Non-payment order recovery missing** — no mechanism to retry/reconcile failed payments
- ⚠️ **Viewing cancellation logic incomplete** — users can book but not cancel
- ⚠️ **Rental availability not reserved** — double-booking possible
- ⚠️ **Dispute resolution flow undefined** — no handling for payment fraud claims

---

## 1. RENTAL BOOKING FLOW ANALYSIS

### Current Implementation

[services/rental-booking.service.js](services/rental-booking.service.js):
```javascript
export async function createRentalViewingOrder(userId, rentalId, phone) {
  // 1. Validate rental exists and is available
  const rental = await findRental(rentalId);
  if (!rental || rental.category !== "KENYAN_RENTAL_HOUSES") 
    throw new Error("Rental not found");
  
  // 2. Create order with VIEWING_SCHEDULED status
  const order = await prisma.order.create({
    data: {
      userId,
      storeId: rental.storeId,
      total: viewingFee,
      status: "VIEWING_SCHEDULED",  // ← Waiting for payment
      paymentMethod: "MPESA",
      orderItems: { create: { productId: rental.id, quantity: 1, price: viewingFee } }
    }
  });
  
  // 3. Return order (user must then pay via STK push)
  return { order, viewingFee };
}
```

**Order Status Lifecycle:**
```
VIEWING_SCHEDULED
    ↓ (Payment successful callback received)
CONFIRMED
    ↓ (Viewing completed, marked by seller)
COMPLETED
    ↓
CLOSED
```

**Current Flow Issues:**

| Issue | Severity | Impact |
|-------|----------|---------|
| No TTL on VIEWING_SCHEDULED | 🔴 HIGH | Users can book indefinitely without paying |
| No retry logic on failed callback | 🔴 HIGH | Failed payments leave orders hanging |
| No cancellation mechanism | 🟠 MEDIUM | Users can't cancel bookings; selling becomes inefficient |
| No double-booking check | 🔴 HIGH | Multiple users can book same viewing slot |
| No seller confirmation flow | 🟠 MEDIUM | No tracking of actual viewing completion |

---

### Problem 1: Payment Timeout Missing

**Scenario:** User books viewing, pays via STK, but callback never arrives (network failure, M-Pesa error, etc.)

**Current State:**
```
Order created: 2024-06-19 10:00 AM, status=VIEWING_SCHEDULED
Payment initiated but callback lost...
Order still exists: 2024-06-19 11:00 PM, status=VIEWING_SCHEDULED (FOREVER)
```

**Risk:**
- Revenue loss (payment may have succeeded on M-Pesa side but callback lost)
- User confusion (user sees unpaid viewing, seller doesn't know about it)
- DB bloat (orphaned orders accumulate)
- Support burden (manual reconciliation needed)

**Required Fix:**
```javascript
// Add to Order schema in Prisma:
- `paymentInitiatedAt: DateTime?` — when STK push sent
- `paymentExpiresAt: DateTime?` — when order should expire if unpaid

// Add scheduled job (Inngest):
export const cleanupExpiredViewings = inngest.createFunction(
  { id: "cleanup-expired-viewings", throttle: { limit: 1, period: "5m" } },
  { cron: "*/30 * * * *" }, // Every 30 minutes
  async ({ step }) => {
    const now = new Date();
    const expired = await step.run("find-expired", async () => {
      return prisma.order.updateMany({
        where: {
          status: "VIEWING_SCHEDULED",
          paymentExpiresAt: { lt: now },
          paymentInitiatedAt: { not: null },
        },
        data: { status: "EXPIRED" }
      });
    });
    return { expiredCount: expired.count };
  }
);

// Add to checkout.service.js:
const paymentExpiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 min TTL
const order = await prisma.order.create({
  data: {
    userId,
    storeId: rental.storeId,
    total: viewingFee,
    status: "VIEWING_SCHEDULED",
    paymentMethod: "MPESA",
    paymentInitiatedAt: new Date(),
    paymentExpiresAt,  // ← NEW: Order expires if payment doesn't arrive
    orderItems: { create: { ... } }
  }
});
```

**Timeline:** 
- After STK push request → `paymentInitiatedAt = NOW()`
- TTL = 15 minutes (M-Pesa API callback typically arrives within 2-5 minutes)
- If 15 min passes → order auto-cancels, viewing slot freed

---

### Problem 2: No Cancellation / Rebooking

**Current State:** Users can book but cannot:
- Cancel their viewing booking
- Rebook if they change their mind
- See their booking status

**Required Fix:**

```javascript
// New endpoint: PATCH /api/store/rentals/:rentalId/viewings/:orderId/cancel
export async function cancelViewingBooking(orderId, userId) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: { userId: true, status: true, paymentMethod: true, total: true }
  });

  if (!order || order.userId !== userId) {
    throw new Error("Order not found or unauthorized");
  }

  const isRefundable = ["VIEWING_SCHEDULED", "CONFIRMED"].includes(order.status);
  if (!isRefundable) {
    throw new Error("Cannot cancel viewing in current status");
  }

  // Update order status
  const cancelled = await prisma.order.update({
    where: { id: orderId },
    data: { 
      status: "CANCELLED",
      cancelledAt: new Date(),
      cancellationReason: "User cancelled viewing"
    }
  });

  // Trigger refund if payment was confirmed
  if (order.status === "CONFIRMED") {
    await issueRefund(orderId, order.total, order.paymentMethod);
  }

  return cancelled;
}
```

**User-Facing Flow:**
1. Buyer: "Book Viewing" → Creates order, initiates STK push
2. Buyer: Waits for payment confirmation
3. Buyer (optional): Cancels viewing → Refund issued, order marked CANCELLED
4. Buyer: Views payment receipt and booking confirmation in order history
5. Seller: Sees confirmed viewing bookings; can confirm completion

---

### Problem 3: Double-Booking Not Prevented

**Scenario:** Two users book viewing for same property on same day/time

**Current Implementation:** No booking slot reservation
```javascript
// Rental shows as "isAvailable: true" to all users
const order = await prisma.order.create({
  data: {
    userId,
    storeId: rental.storeId,
    total: viewingFee,
    status: "VIEWING_SCHEDULED",  // No time slot / availability tracking
    orderItems: { create: { productId: rental.id, quantity: 1, price: viewingFee } }
  }
});
```

**Issue:** Multiple users can create viewing orders for the same property simultaneously.

**Required Fix Option A: Time Slot Based**

Add to Prisma schema:
```prisma
model ViewingSlot {
  id            String    @id @default(cuid())
  rentalId      String
  rental        Product   @relation(fields: [rentalId], references: [id], onDelete: Cascade)
  date          DateTime  // Date of viewing
  timeSlot      String    // e.g., "09:00-10:00"
  maxSlots      Int       @default(1)
  bookedSlots   Int       @default(0)
  createdAt     DateTime  @default(now())
  
  @@unique([rentalId, date, timeSlot])
}
```

**Required Fix Option B: First-Come-First-Serve with Hold**

```javascript
export async function createRentalViewingOrder(userId, rentalId, phone) {
  const rental = await findRental(rentalId);
  
  return prisma.$transaction(async (tx) => {
    // Check if viewing order exists for this rental by this user in last 24h
    const existingBooking = await tx.order.findFirst({
      where: {
        userId,
        orderItems: { some: { productId: rentalId } },
        createdAt: { gt: new Date(Date.now() - 24 * 60 * 60 * 1000) },
        status: { in: ["VIEWING_SCHEDULED", "CONFIRMED"] }
      }
    });
    
    if (existingBooking) {
      throw new Error("You already have an active viewing booking for this property");
    }

    // Create order with 15 minute hold
    const order = await tx.order.create({
      data: {
        userId,
        storeId: rental.storeId,
        total: viewingFee,
        status: "VIEWING_SCHEDULED",
        paymentMethod: "MPESA",
        paymentInitiatedAt: new Date(),
        paymentExpiresAt: new Date(Date.now() + 15 * 60 * 1000),
        orderItems: { create: { productId: rental.id, quantity: 1, price: viewingFee } }
      }
    });
    
    return order;
  }, { isolationLevel: "Serializable" });
}
```

**Recommendation:** Implement **Option B** (First-Come-First-Serve) initially; scale to Option A if high contention.

---

## 2. NON-PAYMENT ORDER HANDLING

### Current State: Limited

[app/api/mpesa-callback/route.js](app/api/mpesa-callback/route.js):
- ✅ Handles successful payment (ResultCode === 0)
- ✅ Handles failed payment (marks order CANCELLED)
- ❌ No retry mechanism if callback failed
- ❌ No manual reconciliation process

```javascript
export async function processCallback(callbackData, resultCode) {
  const isSuccess = String(resultCode) === "0";

  if (isSuccess) {
    // ✅ Mark order as CONFIRMED
    await tx.order.updateMany({
      where: { checkoutRequestId: checkoutId },
      data: {
        status: "CONFIRMED",
        isPaid: true,
        paymentMethod: "MPESA",
        mpesaReceipt: receipt,
        mpesaPhone: phone,
        invoiceCode: await generateUniqueInvoiceCode(year, tx),
        mpesaCallbackProcessedAt: now,
      }
    });
  } else {
    // ✅ Mark order as CANCELLED on payment failure
    await tx.order.updateMany({
      where: { checkoutRequestId: checkoutId },
      data: {
        status: "CANCELLED",
        mpesaCallbackProcessedAt: now,
      }
    });
  }
}
```

### Problem 1: Failed Callbacks Not Reconciled

**Scenario:**
- User initiates STK push → Order created with `paymentInitiatedAt`
- M-Pesa charges user successfully ✓
- Callback sent by M-Pesa but lost (network error, server down, etc.)
- Order remains `VIEWING_SCHEDULED` but M-Pesa confirms payment ✓
- User has been charged but order shows unpaid → Support calls increase

**Required Fix: Manual Reconciliation Endpoint**

```javascript
// New endpoint: POST /api/admin/mpesa-reconcile
export async function reconcilePayments(request) {
  const user = await requireAdmin(request);
  const { startDate, endDate } = await request.json();

  // 1. Find orders still in VIEWING_SCHEDULED with old paymentInitiatedAt
  const orphanedOrders = await prisma.order.findMany({
    where: {
      status: "VIEWING_SCHEDULED",
      paymentMethod: "MPESA",
      paymentInitiatedAt: {
        lt: new Date(Date.now() - 30 * 60 * 1000) // Older than 30 min
      }
    },
    include: { orderItems: true }
  });

  // 2. For each orphaned order:
  // - Check M-Pesa transaction history (if API available)
  // - Manually mark as CONFIRMED if receipt found
  // - Create support ticket if uncertain

  const results = {
    orphanedCount: orphanedOrders.length,
    confirmedCount: 0,
    flaggedCount: 0,
    reconciled: []
  };

  for (const order of orphanedOrders) {
    // Option: Check M-Pesa API for matching transaction
    const mpesaTx = await checkMpesaTransaction(order.total, order.mpesaPhone);
    
    if (mpesaTx && mpesaTx.status === "SUCCESS") {
      // Payment confirmed on M-Pesa side
      await prisma.order.update({
        where: { id: order.id },
        data: {
          status: "CONFIRMED",
          isPaid: true,
          mpesaReceipt: mpesaTx.receipt,
          mpesaCallbackProcessedAt: new Date(),
          reconciliationNote: "Manually reconciled via admin"
        }
      });
      results.confirmedCount++;
      results.reconciled.push({ orderId: order.id, action: "CONFIRMED" });
    } else {
      // Uncertain — flag for manual review
      await prisma.order.update({
        where: { id: order.id },
        data: {
          status: "REQUIRES_REVIEW",
          reconciliationNote: "Flagged: possible failed callback"
        }
      });
      results.flaggedCount++;
      results.reconciled.push({ orderId: order.id, action: "FLAGGED" });
    }
  }

  return results;
}
```

**Implementation Timeline:**
- Immediate: Manual reconciliation UI in admin dashboard
- Week 1: Scheduled daily reconciliation job
- Month 1: M-Pesa API integration for automated checks

---

### Problem 2: Dispute Resolution Undefined

**Scenario:** User claims they paid but order shows unpaid, or charged twice

**Current State:** No dispute mechanism
```
User: "I paid 200 KES but order is still VIEWING_SCHEDULED!"
Support: "Let me manually check..."
Seller: "I don't see any payment..."
System: Has no way to verify claim
```

**Required Fix:**

Add `disputeService.js`:
```javascript
export async function createDispute(orderId, userId, reason) {
  // 1. Verify user owns order
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: { userId: true, total: true, status: true, mpesaPhone: true }
  });
  
  if (order.userId !== userId) {
    throw new Error("Unauthorized");
  }

  // 2. Create dispute ticket
  const dispute = await prisma.dispute.create({
    data: {
      orderId,
      userId,
      reason,
      status: "OPEN",
      mpesaPhoneAtTime: order.mpesaPhone,
      orderTotalAtTime: order.total
    }
  });

  // 3. Notify seller and support team
  await notificationService.notifySupport({
    type: "PAYMENT_DISPUTE_OPENED",
    orderId,
    userId,
    reason
  });

  return dispute;
}

export async function resolveDispute(disputeId, resolution, notes) {
  // Admin-only: Review evidence and decide
  const dispute = await prisma.dispute.update({
    where: { id: disputeId },
    data: {
      status: resolution === "APPROVED" ? "REFUNDED" : "REJECTED",
      resolutionNotes: notes,
      resolvedAt: new Date(),
      resolvedBy: adminId
    }
  });

  if (resolution === "APPROVED") {
    // Issue refund
    await issueRefund(dispute.orderId, dispute.orderTotalAtTime, "MPESA");
  }

  return dispute;
}
```

---

## 3. PAYMENT EDGE CASES

### Case 1: Double Deduction (User Charged Twice)

**Scenario:** User sees duplicate charges on their M-Pesa account

**Current Mitigation:** Idempotency check prevents DB double-update
```javascript
if (matchedOrders[0].mpesaCallbackProcessedAt) {
  // Duplicate callback — already processed
  return { alreadyProcessed: true };
}
```

**Issue:** This prevents database duplication but doesn't help user if M-Pesa itself charged twice.

**Additional Safeguard:**
```javascript
// Add to callback validation
const previousReceipts = await prisma.order.findMany({
  where: {
    mpesaPhone: phone,
    mpesaReceipt: receipt,
    status: "CONFIRMED"
  }
});

if (previousReceipts.length > 0) {
  log.warn({ 
    phone, 
    receipt, 
    duplicateCount: previousReceipts.length 
  }, "Duplicate receipt detected — possible double charge");
  
  // Alert support team
  await alertDuplicateCharge(phone, receipt);
  
  // Don't process; return success to M-Pesa so they don't retry
  return { ResultCode: 0, ResultDesc: "Accepted" };
}
```

---

### Case 2: Amount Mismatch

**Already Covered in [PRODUCTION_SECURITY_AUDIT.md](PRODUCTION_SECURITY_AUDIT.md)**

---

## 4. DEPLOYMENT CHECKLIST

### Database Migrations Required

```sql
-- 1. Add payment timing fields to orders
ALTER TABLE orders ADD COLUMN IF NOT EXISTS "paymentInitiatedAt" TIMESTAMP;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS "paymentExpiresAt" TIMESTAMP;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS "cancelledAt" TIMESTAMP;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS "cancellationReason" VARCHAR(255);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS "reconciliationNote" TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS "mpesaAmountMismatch" DECIMAL;

-- 2. Create disputes table
CREATE TABLE IF NOT EXISTS disputes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "orderId" UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  "userId" UUID NOT NULL REFERENCES users(id),
  reason VARCHAR(255) NOT NULL,
  status VARCHAR(50) NOT NULL DEFAULT 'OPEN', -- OPEN, REFUNDED, REJECTED
  "mpesaPhoneAtTime" VARCHAR(20),
  "orderTotalAtTime" DECIMAL(10,2),
  "resolutionNotes" TEXT,
  "resolvedAt" TIMESTAMP,
  "createdAt" TIMESTAMP DEFAULT NOW()
);

-- 3. Add indexes for performance
CREATE INDEX IF NOT EXISTS "idx_orders_status_paymentInitiated" 
  ON orders(status, "paymentInitiatedAt")
  WHERE status = 'VIEWING_SCHEDULED';

CREATE INDEX IF NOT EXISTS "idx_orders_mpesaPhone" 
  ON orders("mpesaPhone") 
  WHERE "mpesaReceipt" IS NOT NULL;
```

### Inngest Jobs Required

- [ ] `cleanup-expired-viewings` — Every 30 minutes, mark VIEWING_SCHEDULED orders as EXPIRED if paymentExpiresAt has passed
- [ ] `daily-payment-reconciliation` — Every 24 hours, check for orphaned orders and attempt reconciliation
- [ ] `alert-duplicate-charges` — Real-time, when duplicate receipts detected

### Admin Dashboard Updates

- [ ] Viewing bookings management (see pending, confirmed, expired)
- [ ] Payment reconciliation status (orphaned orders, flagged mismatches)
- [ ] Dispute resolution queue (open, resolved, statistics)
- [ ] Payment audit report (by date range, by seller)

### Testing Scenarios

- [ ] Book viewing, let it expire (don't pay within 15 min)
- [ ] Book viewing, cancel before payment
- [ ] Book viewing, cancel after payment (expect refund)
- [ ] Simulate callback loss (order stuck in VIEWING_SCHEDULED, manual reconciliation)
- [ ] Simulate duplicate callback (idempotency test)
- [ ] Simulate amount mismatch (order marked REQUIRES_REVIEW)
- [ ] Simulate duplicate charge (alert support team)

---

## 5. RISK MITIGATION ROADMAP

### Phase 1: BLOCKERS (Before Production)
- [ ] Implement payment TTL (15 minute expiration)
- [ ] Add amount verification with mismatch flagging
- [ ] Implement idempotency check (already done ✓)
- [ ] Add rate limiting to callback endpoint
- [ ] Fix error message disclosure

### Phase 2: MVP (First Week)
- [ ] Viewing cancellation endpoint
- [ ] Manual reconciliation admin endpoint
- [ ] Orphaned order detection job
- [ ] Dispute creation & resolution flow

### Phase 3: POLISH (First Month)
- [ ] Automated daily reconciliation job
- [ ] M-Pesa API transaction lookup
- [ ] Advanced fraud detection (duplicate charges)
- [ ] Payment audit dashboard

---

## Recommendations

1. **Prioritize Payment Expiration:** Without this, orders can hang indefinitely, causing user confusion and support burden.

2. **Implement Dispute Mechanism Early:** Payment issues are likely; having a structured process reduces support friction.

3. **Daily Reconciliation:** Automatic orphaned order detection + manual review queue = confidence in payment integrity.

4. **Monitor for Duplicates:** Add alert system for duplicate receipts; early warning of fraud patterns.

5. **Seller Communication:** Provide sellers API access to see confirmed viewings; automate confirmation reminders.

---

**Status:** Ready for Phase 1 implementation  
**Blockers:** 4 items (payment TTL, amount verification, rate limiting, error disclosure)  
**Timeline to Production:** 1 week for Phase 1, then safe to launch

