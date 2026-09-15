# Ticket PDF delivery

Ticket PDFs use the existing private `R2_BUCKET_NAME` bucket (`nexa-pdfs` in this
installation). Optionally set `R2_TICKET_BUCKET_NAME` to use another private bucket;
when absent or blank, it falls back to `R2_BUCKET_NAME`. No extra bucket setting is
needed for the existing private bucket. Keep both r2.dev public access and public
custom domains disabled. The existing R2 credentials must have object read/write
access to the selected bucket. Bucket privacy is configured in R2, not enforced by
the bucket name or cache headers. Do not expose the
ticket bucket through a public Worker. No browser CORS configuration is needed:
the browser navigates to the signed download URL instead of fetching its bytes.

Sync the deployed `/api/inngest` endpoint and confirm `generate-ticket-pdf` is
registered. Existing Inngest event and signing keys must be configured. Generation
runs in one step with a maximum of four concurrent jobs and one per ticket. The
step checks storage before rendering, and retries failures five times. Monitor
failed runs and queue delay in Inngest; replay failed runs after resolving outages.

Confirmed-payment fulfillment queues each issued ticket. Downloads of older or
transferred tickets generate and store missing PDFs during the authenticated
download request, so a delayed or unavailable worker cannot leave buyers stuck
in preparation. Existing PDFs still use the cached object. Holder details version the
object key so transferred tickets do not reuse the previous holder's PDF.
Fulfillment, PDF event delivery, and email delivery use separate durable steps;
queue or email retries do not repeat a completed entitlement-creation step.
Repeated requests within one minute share an event ID. Storage errors are not
cache misses: downloads return 503 without rendering or enqueueing more work.

Owners of valid, paid tickets receive a 60-second signed download URL. Treat it
as a bearer credential: anyone holding it can download until it expires. Existing
links cannot be revoked immediately on transfer/refund. Responses and objects
use private/no-store cache control. The UI polls every ten seconds, at most six
times for older deployments, then offers a manual retry. The download endpoint
now returns a ready URL after generation, or an error if rendering/storage fails.
PDFs over 8 MB fail generation.

Legacy `tickets/<id>.pdf` files in the general bucket are no longer read or written
by this flow. Review and remove legacy publicly accessible ticket objects before
launch, without affecting unrelated assets. This change does not delete them.

Deployment smoke test: complete a test purchase, observe the queued job, download
as its owner, verify another account cannot get a URL, and verify unsigned access
to the private object fails. Repeat with a transfer and simulated R2 failure.
Automated tests mock R2/Inngest; they do not verify live bucket permissions or
production job registration.

Run the focused regression suite with:
`npm test -- tests/unit/ticket-pdf-delivery.test.js tests/unit/ticket-pdf-fulfillment.test.js tests/lib/ticketStorage.test.js tests/unit/ticket-download-button.test.jsx`.
