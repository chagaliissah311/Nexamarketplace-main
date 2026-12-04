# Physical Ticket Launch Cheat Sheet

Keep `PHYSICAL_TICKETS_ENABLED` off until step 6. Work through this list in order.

1. **Set the real website address.** In Vercel, set `NEXT_PUBLIC_BASE_URL` to the production HTTPS domain and redeploy. This address is baked into ticket PDFs when the site builds.
2. **Merge and check deployment.** Merge the pull request. In Vercel → Deployments, make sure the new Production deployment says **Ready**. The GitHub deploy workflow may fail separately because of pre-existing tests; check the Vercel deployment itself.
3. **Smoke-test with payments off.** Leave `PHYSICAL_TICKETS_ENABLED=false`. Open an event page, organizer check-in, a legacy ticket download, and the admin orders page.
4. **Check Inngest.** Sync Inngest. Confirm `reconcile-physical-ticket-payments` appears and is enabled. With the flag off, it returns immediately without querying the database.
5. **Check the event details.** Confirm the Campus Got Talent venue is exactly **Forestry Grounds, University of Eldoret Main Campus**. Compare the start time with the poster and confirm **9:30 AM Nairobi time**.
6. **Run the hidden test event.** Make an unpublished event with one Student tier at the lowest allowed price. Turn on `PHYSICAL_TICKETS_ENABLED` in Vercel and redeploy. Create 10 tickets. Download the PDF and confirm it shows the real domain. Scan and pay for one ticket. Confirm it says PAID, admits once, then says `ALREADY USED` on the second scan. Void the other nine tickets.
7. **Check PayHero’s real response.** Look up that payment using the saved reference. Blank the phone and receipt, then record the actual response fields in `OPERATIONS.md`. Do not copy a mock response.
8. **Print a sample.** Print one real sheet. Scan it using a different phone and confirm the QR opens the production ticket page. Print the rest only after it works.
9. **Handle the 33 old tickets.** They are legacy tickets and still admit without a payment check. An authorized organizer can delete an unused, unchecked ticket in event operations and issue a replacement using the existing legacy ticket generator. The app refuses deletion after check-in and has no legacy-ticket void button; do not edit the database to void one. Coordinate exceptions with the event owner.
10. **Roll back if needed.** Turn `PHYSICAL_TICKETS_ENABLED` off and redeploy. Restore a Neon backup only as a last resort. Never edit the applied migration.
