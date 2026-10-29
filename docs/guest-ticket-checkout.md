# Guest ticket checkout

Guest checkout is limited to event tickets. It is controlled by the server-side
environment variable `ENABLE_GUEST_TICKET_CHECKOUT`, which defaults to disabled
when unset. Set it to the exact string `true` to enable it. Apply the guest
ticket checkout Prisma migration before enabling the flag.

To disable guest checkout, set the variable to `false` or remove it and redeploy.
The server rejects new guest orders and guest payment initialization while
disabled; authenticated ticket checkout remains available. Complete or resolve
unpaid guest orders before disabling, because they cannot start payment while
the flag is off. Existing guest ticket links continue to work so paid buyers
can retrieve tickets. Keep the database migration and guest-order records in
place when rolling back the feature; removing the schema would orphan paid
guest orders and refund records.

Guest purchases use a server-issued, random bearer credential. Only its SHA-256
hash is stored in the database. The private ticket link carries the credential
in the URL fragment (not in the HTTP request URL); the browser exchanges it for
an HttpOnly, SameSite=Lax cookie. The credential expires 30 days after the
latest event date, with a one-year minimum. Guests receive a ticket access email
at checkout and the existing verified-payment ticket email after fulfillment.
Repeated payment initialization requests reuse the active PayHero attempt. If an
attempt expires or its status is ambiguous, do not start another attempt for
the same order until its payment status has been confirmed.
