# Payment Processing Troubleshooting Guide

## Problem: Vote Status Stays at PROCESSING After Successful Payment

When a user makes a payment successfully (they see the USSD confirmation on M-Pesa), but the database still shows the vote status as "PROCESSING" instead of "COMPLETED".

## Root Causes & Solutions

### 1. **Callback URL Not Configured in M-Pesa Settings**
**Symptom:** Callback is never received
**Fix:** 
- Log into M-Pesa Developer Portal (https://developer.safaricom.co.ke/)
- Go to your app settings
- Verify "Callback URL" is set correctly:
  - Sandbox: `https://yourdomain.com/api/mpesa-callback`
  - Production: Must use HTTPS with valid certificate
- Test: Make a payment and check server logs for "checkpoint: POST_callback_received"

### 2. **Callback Being Rejected Due to IP Address**
**Symptom:** Callback rejected with "IP not allowed" in logs
**Fix:**
- Check environment variable: `MPESA_ALLOWED_IPS`
- Whitelist M-Pesa IP addresses: `196.201.214.200` and `196.201.214.206`
- Or set `MPESA_ALLOW_ANY_IP=true` for development (NOT recommended for production)

### 3. **Callback Signature Verification Failing**
**Symptom:** Log shows "M-Pesa callback signature verification failed"
**Fix:**
- Verify `MPESA_CALLBACK_SECRET` is set correctly
- If not set, the system falls back to verifying with M-Pesa STK query (slower but works)
- Test callback format: `POST /api/debug/mpesa-callback-test` (development only)

### 4. **Vote Not Being Matched in Callback**
**Symptom:** Callback received but vote not found
**Root Cause:** Phone number or amount mismatch between vote and callback
**Debug Steps:**
1. Find stuck vote: `GET /api/admin/stuck-votes` (requires `Authorization: Bearer <ADMIN_SECRET>`)
2. Manual reconciliation: `POST /api/admin/reconcile-vote` with voteId
3. Analyze callback format: `POST /api/debug/mpesa-callback-test` (development only)

### 5. **Database Constraint Violation**
**Symptom:** Error updating vote with checkoutRequestId
**Fix:**
- Run: `SELECT * FROM "Vote" WHERE "checkoutRequestId" IS NOT NULL GROUP BY "checkoutRequestId" HAVING COUNT(*) > 1;`
- If multiple votes have same checkoutRequestId, one needs to be manually fixed
- The @unique constraint on checkoutRequestId should prevent new duplicates

### 6. **Callback Data Format Issue**
**Symptoms:**
- Phone number not extracted correctly
- Amount not extracted correctly
- Receipt number missing

**Debug Process:**
```bash
# Step 1: Get a stuck vote
curl -H "Authorization: Bearer <ADMIN_SECRET>" \
  https://yoursite.com/api/admin/stuck-votes

# Step 2: Try manual reconciliation
curl -X POST -H "Authorization: Bearer <ADMIN_SECRET>" \
  -H "Content-Type: application/json" \
  -d '{"voteId": "vote_xyz123"}' \
  https://yoursite.com/api/admin/reconcile-vote

# Step 3: Check response for detailed error
```

## Quick Fix for Existing Stuck Votes

### Method 1: Automatic Reconciliation (Recommended)
```bash
curl -X GET \
  -H "Authorization: Bearer <ADMIN_SECRET>" \
  https://yoursite.com/api/admin/stuck-votes
```

This will:
1. Find all votes stuck in PROCESSING
2. Verify each with M-Pesa STK query
3. If verified as paid, automatically reconcile them
4. Return full report of all actions taken

### Method 2: Manual Reconciliation for Specific Vote
```bash
curl -X POST \
  -H "Authorization: Bearer <ADMIN_SECRET>" \
  -H "Content-Type: application/json" \
  -d '{"voteId": "clh1234abcd"}' \
  https://yoursite.com/api/admin/reconcile-vote
```

## Configuration Checklist

- [ ] `MPESA_CALLBACK_URL` is set and correct
- [ ] `MPESA_SHORTCODE` is configured
- [ ] `MPESA_PASSKEY` is configured  
- [ ] `MPESA_CONSUMER_KEY` is configured
- [ ] `MPESA_CONSUMER_SECRET` is configured
- [ ] `MPESA_CALLBACK_SECRET` is set (or intentionally empty for fallback verification)
- [ ] `MPESA_ALLOWED_IPS` includes M-Pesa IPs (or is empty for testing)
- [ ] `ADMIN_SECRET` is set for admin endpoints
- [ ] Callback URL is reachable from internet (not localhost)
- [ ] Callback URL has valid HTTPS certificate
- [ ] Callback URL is in M-Pesa Developer Portal settings

## Monitoring

Add these logs to your monitoring/alerting:
- `checkpoint: handleVotePaymentSuccess_no_match` - indicates matching failure
- `checkpoint: processCallback_vote_result` with `voteSuccess: false` - callback processing failed
- `checkpoint: POST_callback_received` - confirms callback is being received

## Testing Callback Manually

In development, test the callback format:

```bash
POST /api/debug/mpesa-callback-test
Authorization: Bearer <ADMIN_SECRET>
Content-Type: application/json

{
  "Body": {
    "stkCallback": {
      "MerchantRequestID": "test-123",
      "CheckoutRequestID": "ws_co_12345678",
      "ResultCode": 0,
      "ResultDesc": "The service request has been processed successfully.",
      "CallbackMetadata": {
        "Item": [
          {"Name": "Amount", "Value": 10},
          {"Name": "MpesaReceiptNumber", "Value": "LK451A1A6Z"},
          {"Name": "PhoneNumber", "Value": 254712345678},
          {"Name": "TransactionDate", "Value": 20240101123456}
        ]
      }
    }
  }
}
```

## Next Steps

1. Check logs for which step is failing
2. Use diagnostic endpoints to understand the issue
3. Apply the appropriate fix from above
4. Run reconciliation for stuck votes
5. Test with a new payment to confirm fix

For persistent issues, check:
- Server logs in `/var/log/` or your logging service
- Database query results
- M-Pesa STK query verification results
