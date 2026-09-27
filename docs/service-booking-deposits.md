# Entertainment service deposits

Publish an **Entertainment service — 50% deposit** from Store → Add product.
This creates an available custom in-person service. Event tickets, digital
downloads, subscriptions and rentals keep their existing purchase flows.

1. Buyer requests a quote from the product page.
2. Seller quotes a total in whole KES (minimum 20).
3. Buyer accepts the quote and deposit terms; deposit becomes payable immediately.
4. Buyer pays via PayHero M-Pesa STK. Provider verification confirms the booking
   and credits only the received installment to seller balance and ledger.
5. Seller starts work and marks it delivered.
6. Buyer approves completed work. Only then is the balance payable.
7. Verified balance payment completes the booking.

For KES 10,000 the payments are 5,000 and 5,000. An odd total such as KES 101
is split into 51 and 50 to match the existing whole-KES gateway integration.
The quote total does not increase.

## Payment integrity

`ServiceBookingPayment` retains individual attempts, including failed attempts.
Booking row locks serialize starts, transitions and settlements. Partial unique
indexes prevent more than one processing or completed attempt per installment.
Provider references and receipts are unique. Callback bodies never authorize
service payment settlement; authenticated PayHero status lookup supplies the
amount, receipt and payment result. Duplicate notifications do not credit twice.

Timeouts do not automatically authorize retry, since an STK may already have
been sent. Use **Check payment status**. A verified callback can recover a lost
initiation response when its provider lookup matches the attempt's external
reference. If there is no recoverable reference, support must reconcile it with
the provider before allowing another attempt. Received payments after disputes,
cancellations or conflicting attempts become `REQUIRES_REVIEW` without seller
credit. Administrators can review these payments at `/admin/service-booking-payments`.
They can credit a verified installment to the seller, or record a refund after
issuing it through the payment provider. Both decisions require an admin note
and are recorded with the administrator identity. A refund reference is required
for refund decisions. The console does not issue refunds itself. Seller credit
is blocked while another attempt for the same installment is processing, paid,
or also under review; resolve duplicate attempts before crediting one.

## Database rollout

Apply `20260926120000_service_booking_split_payments` followed by
`20260927120000_harden_service_installments` and
`20260927150000_admin_service_payment_resolution`, then regenerate the Prisma client
and deploy the application. The second migration preserves payment records and
replaces installment uniqueness with attempt history and guarded active states.
The third migration adds the auditable admin resolution record and refund status.
Existing booking amounts and payment statuses are not rewritten or inferred.
Legacy bookings without valid deposit terms or verified deposit records require
review before payment. No `db push`, database reset or destructive table rebuild
is needed.

Validate the two-payment journey in the provider environment before advertising
it as live. Automated tests stub the gateway and never initiate real charges.
