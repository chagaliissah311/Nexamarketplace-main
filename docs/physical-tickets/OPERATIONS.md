# Physical Ticket Operations

## Create a batch

1. Confirm `PHYSICAL_TICKETS_ENABLED=true` only in the intended preview or production environment.
2. Open the organizer event page and select an ACTIVE tier with a saved KES price.
3. Create a quantity in multiples of 10 where practical. Batches above 500 tickets are split into PDF chunks.
4. Add a label or seller only if it identifies the real distributor.
5. Keep the saved batch price and tier; do not change the client-provided amount.

## Print and test one sheet

1. Download the batch PDF from the organizer screen.
2. Verify the stored venue and event date appear on the ticket, and confirm the tier differs visibly from adjacent tiers.
3. Scan one QR with a phone and open `/t/<shortCode>`.
4. Use a real small payment only in preview. Confirm the pay page reaches Paid and the status endpoint remains cheap.
5. Keep the remaining sheets voided or damaged tickets out of the gate inventory.

## Run the gate

1. Open the organizer check-in page.
2. Scan or enter a short code.
3. Paid tickets admit once. Repeated scans return Already Used with the existing check-in time.
4. UNPAID, PENDING, and VOID tickets do not admit.
5. Legacy physical tickets and online tickets continue through the existing flow.

## Cash sales

1. Find the UNPAID ticket in the organizer manager.
2. Record the reason and use Mark as cash paid.
3. A ticket that is already PAID or VOID is not changed.
4. Reconcile M-Pesa and cash counts through the money report.

## Void or delete

1. Void a ticket or batch and provide a reason. Void is preferred for any paid or attempted ticket.
2. Deletion refuses PENDING, PAID, VOID, and tickets with payment attempts.
3. An UNPAID pay-first ticket with no attempts may be deleted; the trace audit stores the short code and batch number first.

## How a payment is verified

PayHero's transaction-status endpoint is queried only with the `payheroReference` saved from our initiate response. A ticket becomes PAID only when that endpoint returns a success status. Callback data never proves success; a callback PayHero reference that differs from the saved reference is ignored. If status includes an amount, it must equal the saved server-computed ticket price. If status omits amount, the server-computed amount sent to PayHero is used. Callback amount, external reference, and receipt are cross-checks only. The status response receipt is preferred; callback receipt is used only when status has none. A receipt already used by another attempt leaves this ticket unpaid/pending and raises a Sentry alert without personal data.

Residual risk: this relies on PayHero's status endpoint accurately reporting the transaction associated with the stored initiate reference. When the endpoint omits amount and receipt, the callback receipt is only a fallback identifier, not evidence of payment; reconciliation or an operator must resolve missing provider data.

## Live PayHero response capture

Not yet captured: no real physical-ticket payment has been made in this environment. During the hidden-event test, query PayHero with the attempt's saved `payheroReference`, remove the phone and receipt from the captured response, and replace this note with the actual response fields and which of `Amount` and `MpesaReceiptNumber` it includes. Do not fill this section from mocked test data or include credentials or personal data.

1. Use Re-check payment on the PENDING attempt.
2. QUEUED attempts older than 2 minutes are reconciled in Inngest.
3. Attempts older than 30 minutes time out and release the ticket to UNPAID if no other attempt succeeded.

## Rollback

1. Set `PHYSICAL_TICKETS_ENABLED=false` first.
2. Legacy and online flows continue; new routes and gate/payment behavior return off.
3. Prefer Neon restore to a reviewed backup branch.
4. Use `docs/physical-tickets/ROLLBACK.md` only after a backup and review. Never apply it to the live branch without approval.
