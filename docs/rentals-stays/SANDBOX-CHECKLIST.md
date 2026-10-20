# Stay payment sandbox checklist

Use only non-production host/guest accounts and the M-Pesa Daraja or Pesapal
sandbox. Set the stay's nightly rate to KES 50 for two nights with a zero
cleaning fee so checkout totals exactly KES 100. Do not use a real phone number
or a live payment environment.

## Local mocked Playwright journey (not a provider sandbox)

For the automated host-to-guest journey, copy only the development Clerk
`CLERK_SECRET_KEY` and `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` entries into an
ignored `.env.stay-playwright` file. Do not copy any database setting or load
`.env.local`, `.env.production`, or any file containing a production database
URL. The guarded runner reads database settings only from `.env.test`, checks
that the Clerk file contains exactly those two keys, creates a temporary
project mirror without `.env*` files, and refuses mock payments in production
or on a non-allow-listed host.

1. Run `npm run test:stay-e2e -- auth host`; manually sign in in the opened
   browser with the non-production host account. Repeat with `auth guest` and a
   separate test guest account. The saved browser states are kept outside the
   repository under `~/.cache/nexafriqa-stay-e2e/`.
2. Run
   `npm run test:stay-e2e -- test --confirm-test-database-writes`.
   The test creates a uniquely tagged stay, searches and books it with the
   mock-only payment choice, checks host visibility, then cancels as the guest.
3. Expected database state before teardown: booking `CONFIRMED`, one
   `StayPaymentAttempt` `SUCCEEDED` with the verified total, no
   `UnmatchedPayment` row for the matched mock payment, and after cancellation
   a `RefundRecord` `REQUIRED`. The test removes only its uniquely named stay
   and dependent rows. No payment provider is contacted.

This mock flow does not replace or count as Daraja/Pesapal sandbox testing.

## M-Pesa (Daraja sandbox)

1. As the host, publish a stay with those rates and dates open.
2. As the guest, search for the stay, select the two-night range, choose
   **M-Pesa**, enter a Daraja sandbox test phone, then click **Hold dates and
   pay**.
3. Complete or reject the sandbox STK prompt. On success, wait for the verified
   callback and confirm the booking appears as `CONFIRMED`.
4. Inspect `StayPaymentAttempt`: it should be `SUCCEEDED`, have a provider
   reference, and record a verified amount of KES 100. `UnmatchedPayment` should
   normally have no row; if the callback arrived before its attempt could be
   matched, expect a temporary unmatched row and confirm reconciliation fills
   `attemptId` and `matchedAt`.
5. As the guest, cancel the eligible confirmed booking. `StayBooking` should be
   `CANCELLED`, and its `RefundRecord` should be `REQUIRED` for KES 100.
6. In the admin stay-refunds page, record the sandbox refund reference and
   processing note. The `RefundRecord` should become `COMPLETED`. Refunds are
   recorded manually; the application does not call a provider refund API.

## Pesapal sandbox

1. Publish another stay with a two-night KES 50 rate and zero cleaning fee.
2. As the guest, choose **Pesapal** and click **Hold dates and pay**. Complete
   the redirected Pesapal sandbox checkout for KES 100.
3. After the verified status callback, confirm `StayBooking` is `CONFIRMED` and
   its `StayPaymentAttempt` is `SUCCEEDED` with the provider reference and
   verified KES 100 amount.
4. `UnmatchedPayment` should normally have no row; if an early notification was
   unmatched, verify it is later associated with the payment attempt.
5. Cancel the eligible booking as the guest. Confirm `StayBooking` is
   `CANCELLED` and `RefundRecord` is `REQUIRED` for KES 100, then record the
   manual sandbox refund in the admin page and verify `RefundRecord` becomes
   `COMPLETED`.
