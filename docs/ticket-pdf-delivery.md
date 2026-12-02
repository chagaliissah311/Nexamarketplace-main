# Ticket PDF delivery

## Printable ticket sheets

The Organizer Check-in page offers A4 print sheets and individual PDFs.
`GET /api/tickets/download?eventId=…&tierId=…` and the individual ticket PDF
route require an authenticated administrator, event owner, or active event
staff member. The batch endpoint includes only paid, non-refunded tickets for
that event and selected tier. Buyers and guest ticket links cannot download
PDFs. Each sheet holds up to ten actual tickets per page in a
5 by 2 grid; a partial final page contains no filler tickets. Sheets support up
to 2,000 already-issued tickets (200 A4 pages); larger requests return HTTP 413
instead of silently truncating the sheet. Re-downloading reproduces the same
persisted ticket codes; issuing another code requires a separate ticket record
through the existing paid-order fulfillment flow. PDFs are
rendered by the authenticated Node.js route and returned with private, no-store
headers. Sheet generation does not create ticket records:
the normal paid-order fulfillment flow issues each ticket before it appears in
the Access page.

Gate verification uses the live `/api/events/check-in` endpoint. An offline
scan may be queued for later validation, but the UI labels it pending and does
not count it as confirmed entry. Gate staff must reconnect for server-side
validation and atomic redemption.

Organizer PDF requests render synchronously in the authenticated Node.js route
and return the PDF bytes with private, no-store headers. These downloads do not
require R2 or Inngest configuration and do not issue bearer download URLs. Older
R2 objects or queued PDF jobs do not grant download permission; the route checks
the current organizer, event owner, or active event staff authorization on every
request.

Legacy `tickets/<id>.pdf` files in the general bucket are no longer read or written
by this flow. Review and remove legacy publicly accessible ticket objects before
launch, without affecting unrelated assets. This change does not delete them.

Deployment smoke test: download a paid ticket from the organizer portal as the
event owner and active staff, then confirm a buyer and unrelated account receive
403 from both individual and tier-sheet PDF endpoints. Verify refunded tickets
are excluded and the printable sheet keeps each tier separate.

Run the focused regression suite with:
`npm test -- --dir tests tests/unit/ticket-pdf-delivery.test.js tests/unit/ticket-sheet-pdf.test.js tests/unit/ticket-sheet-route.test.js tests/unit/ticket-download-button.test.jsx`.
