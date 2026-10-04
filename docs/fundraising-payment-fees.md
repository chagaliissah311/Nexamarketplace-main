# Fundraising donation fee policy

Donation fees are calculated on the server and recalculated by the client only to preview the same policy before checkout. The server persists the gift amount, fee components, final provider charge, and beneficiary proceeds separately. Provider callbacks are verified against the final charged amount.

Configure the fee policy in the deployment environment:

| Variable | Meaning | Default |
| --- | --- | --- |
| `FUNDRAISING_PLATFORM_FEE_BPS` | Platform fee in basis points; 100 bps = 1% | `0` |
| `FUNDRAISING_MPESA_FEE_BPS` | M-Pesa percentage fee in basis points | `0` |
| `FUNDRAISING_MPESA_FIXED_FEE_CENTS` | M-Pesa fixed fee in KES cents | `0` |
| `FUNDRAISING_PESAPAL_FEE_BPS` | Pesapal percentage fee in basis points | `0` |
| `FUNDRAISING_PESAPAL_FIXED_FEE_CENTS` | Pesapal fixed fee in KES cents | `0` |

Set provider values from the current commercial tariff for the merchant account before enabling fee coverage in production. Provider tariffs can vary by account and transaction type. Zero defaults intentionally avoid inventing or charging a fee before the operator configures an approved policy.

When the donor covers fees, provider percentage fees are grossed up against the final charge so the campaign gift remains intact. Otherwise, fees reduce the displayed beneficiary proceeds and the provider is charged only the intended gift amount.

## Disputes and refunds

Open disputes hold the campaign's beneficiary proceeds out of payout availability until finance resolves the case. Cancelling a campaign creates or reopens a refund case for each confirmed donation; it does not send funds automatically because the original payment destination is not retained. Finance confirms the donor's destination and resolves each case through the supported refund workflow. M-Pesa refunds use the explicitly configured FUNDRAISING_REFUND_POLICY (full_charge or donation_only); there is no default. Fee shortfalls require separately funded platform accounts and FUNDRAISING_REFUND_FEE_SOURCE=platform. See fundraising-phase6.md before enabling refunds. The recipient phone is collected during finance review, encrypted at rest, and checked against the provider callback before settlement. Pesapal refunds are completed in the provider portal, then recorded by finance with the provider refund reference. Unknown or failed M-Pesa outcomes remain reserved until manually reconciled.

## Notifications and campaign updates

Fundraising receipt, milestone, campaign-update, and confirmation-SMS deliveries run as retrying Inngest jobs. Set `RESEND_API_KEY` and `DONATION_RECEIPT_EMAIL_FROM` for email. Set `SMS_PROVIDER=africas-talking` with `AT_USERNAME` and `AT_API_KEY`, or `SMS_PROVIDER=twilio` with `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_FROM`. SMS confirmation and campaign-update email are opt-in. Consented SMS numbers are encrypted using `FUNDRAISING_PHONE_ENCRYPTION_KEY`; keep that key stable and secret-managed. Apply the Phase 7 fundraising migrations before enabling these flows.

## Admin exports

Finance and super-admin roles can download donation, payout, and campaign-summary reports as CSV or PDF from `/fundraising-admin/reports`. Exports are capped to the latest 5,000 records and exclude donor email addresses and phone numbers.

## Monthly M-Pesa donations

Set `FUNDRAISING_PHONE_ENCRYPTION_KEY` to a high-entropy secret in the deployment secret manager before enabling monthly plans. Saved M-Pesa numbers are stored using AES-256-GCM and decrypted only in the scheduled worker to initiate an STK prompt. Keep this key stable and backed up securely; rotating it requires re-encrypting existing plan phone values.

The scheduler sends a reminder about 24 hours before a due charge, then starts a new STK prompt. M-Pesa requires explicit donor approval for every cycle; the system never silently charges a stored number. Failed prompts retry once per day up to three attempts, after which the plan pauses until the donor resumes it. Donors can cancel at any time from `/fundraising/dashboard`.

## Creator KYC and administration

Set `KYC_R2_BUCKET_NAME=nexa-pdfs` to store private KYC documents in the existing R2 bucket under the `fundraising-kyc/` prefix. Keep the bucket private. The current KYC form uploads through the same-origin app server (4 MB per document); browser-to-R2 CORS is not required for that path. Files are stored under per-user keys and only admins receive short-lived signed download links.

Set `FUNDRAISING_KYC_ENCRYPTION_KEY` and `KYC_OTP_SECRET` to separate high-entropy deployment secrets. National ID and phone values are encrypted with AES-256-GCM; the OTP secret is used only to HMAC temporary codes stored in Redis. Configure `AT_USERNAME` and `AT_API_KEY` for Africa's Talking SMS delivery. Phone challenges expire after 10 minutes, allow five guesses, and the verified-phone grant expires after 15 minutes.

Fundraising staff roles are stored separately from marketplace roles: `super_admin` manages access, `moderator` reviews campaigns, and `finance` can access KYC/payout workflows. Existing marketplace admins and `ADMIN_EMAIL` are treated as fundraising super admins until explicit memberships override them.

## KYC deployment requirements

- Set `KYC_R2_BUCKET_NAME=nexa-pdfs` and keep the bucket private; KYC documents use the separate `fundraising-kyc/` object prefix. Reuse the configured R2 credentials, but do not expose this bucket through `R2_PUBLIC_URL` or a public custom domain.
- Current KYC uploads are relayed by the app server and require no browser-to-R2 connection. Only legacy clients using signed direct uploads require R2 CORS.
- Set high-entropy `FUNDRAISING_KYC_ENCRYPTION_KEY` and `KYC_OTP_SECRET` values in the deployment secret manager. Do not rotate the encryption key without re-encrypting existing ID/phone fields.
- Configure `SMS_PROVIDER=africas-talking` with `AT_USERNAME` and `AT_API_KEY` for SMS OTP delivery. Alternatively, `SMS_PROVIDER=onscreen` displays the code in the app without proving phone ownership; enable it only when that tradeoff is accepted. OTP delivery otherwise fails closed when credentials are missing.
- Apply the Phase 6 migration before serving KYC or moderation routes. Admin document links are generated only after server-side role checks and expire after three minutes.