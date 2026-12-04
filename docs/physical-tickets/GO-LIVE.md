# Physical Ticket Go-Live Checklist

Follow these steps in order. Do not turn on `PHYSICAL_TICKETS_ENABLED` until step f.

## Launch order

a. In Vercel, set `NEXT_PUBLIC_BASE_URL` to the real production HTTPS domain, then redeploy so the URL is included in the build. This value is baked in at build time.

b. Merge the pull request. In Vercel → Deployments, confirm that the new Production deployment is **Ready**. The GitHub deploy workflow may fail separately on pre-existing tests; verify the Vercel Production deployment itself.

c. Keep `PHYSICAL_TICKETS_ENABLED=false`. Smoke-test an event page, organizer check-in, a legacy ticket download, and the admin orders page.

d. Sync Inngest and confirm `reconcile-physical-ticket-payments` appears and is enabled. With the feature flag off, the function returns immediately without querying the database.

e. Check the real Campus Got Talent event record. Set the venue to exactly `Forestry Grounds, University of Eldoret Main Campus`. Compare its start time with the poster and confirm it is 9:30 AM Nairobi time.

f. Create a hidden, unpublished test event with one Student tier at the lowest allowed price. Set `PHYSICAL_TICKETS_ENABLED=true` in Vercel and redeploy. Create 10 tickets; download the PDF and confirm it shows the real domain. Scan and pay for one ticket. Confirm it becomes PAID, admits once, and a second scan says `ALREADY USED`. Void the other nine tickets.

g. For that real payment, query PayHero's transaction-status endpoint with the saved `payheroReference`. Capture the actual response, blanking the phone and receipt, and record its fields and values (with personal data removed) in `OPERATIONS.md`. Do not infer the response shape from a mock.

h. Print **one** real sheet. Scan it from a different phone and confirm the QR opens the production ticket page. Only then print the rest.

i. The 33 legacy tickets have no pay-first payment status and continue to admit without a payment check. For an unused, unchecked legacy ticket, an authorized organizer can delete it from event operations, then issue a replacement through the existing legacy ticket generator. Deletion is refused for checked-in tickets. There is no supported legacy-ticket void action in this app; do not edit the database to void one. Keep checked-in records and coordinate any exceptional replacement with the event owner.

j. To roll back, set `PHYSICAL_TICKETS_ENABLED=false` and redeploy. Restore a Neon backup only as a last resort. Never edit the applied migration.

## Before enabling payments

- Keep PayHero credentials server-side and confirm the physical callback URL is reachable over HTTPS.
- Use the matching event, tier, and test price; do not use a real attendee list for the hidden test event.
- Follow the payment verification instructions in `OPERATIONS.md` and watch Sentry for duplicate-receipt alerts.
