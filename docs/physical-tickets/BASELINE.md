# Fresh-Branch Baseline

Branch: `feature/physical-tickets-pay`

Source: fresh-branch baseline run on `origin/main` with the schema and migration additions staged on the branch.

## Failing test files

The following 37 test files failed in the baseline Vitest run:

1. `.production-nexapay/tests/api/store-product-video.test.js`
2. `.production-nexapay/tests/unit/dispute.test.mjs`
3. `.production-nexapay/tests/services/fundraising-receipt.test.js`
4. `.production-nexapay/tests/services/fundraising-campaign-activity.test.js`
5. `.production-nexapay/tests/services/fundraising-admin-roles.test.js`
6. `.production-nexapay/tests/services/fundraising-recurring-donation.test.js`
7. `.production-nexapay/tests/api/withdrawals-route.test.js`
8. `.production-nexapay/tests/services/fundraising-donor.test.js`
9. `.production-nexapay/tests/services/fundraising-finance.test.js`
10. `.production-nexapay/tests/services/fundraising-recurring-lifecycle.test.js`
11. `.production-nexapay/tests/services/fundraising-kyc.test.js`
12. `.production-nexapay/tests/unit/ticket-download-button.test.jsx`
13. `.production-nexapay/tests/unit/stay-host.service.test.js`
14. `.production-nexapay/tests/e2e/messaging.test.js`
15. `.production-nexapay/tests/services/fundraising-moderation.test.js`
16. `.production-nexapay/tests/store-rental-create.test.jsx`
17. `.production-nexapay/tests/unit/cart-persistence.test.jsx`
18. `.production-nexapay/tests/e2e/role-journeys.test.js`
19. `tests/unit/organizer-ticket-download-auth.test.js`
20. `tests/unit/cart-persistence.test.jsx`
21. `.production-nexapay/tests/unit/ticket-pdf-delivery.test.js`
22. `.production-nexapay/tests/fundraising-campaign-wizard.test.jsx`
23. `tests/fundraising-campaign-wizard.test.jsx`
24. `tests/integration/stay-booking.concurrency.test.js`
25. `.production-nexapay/tests/e2e/capabilities.spec.js`
26. `.production-nexapay/tests/e2e/ambassador-referral-purchase.spec.js`
27. `.production-nexapay/tests/e2e/public-marketplace.spec.js`
28. `.production-nexapay/tests/e2e/fundraising.spec.js`
29. `.production-nexapay/tests/e2e/critical-user-flows.spec.js`
30. `.production-nexapay/tests/e2e/payment-callback.spec.js`
31. `.production-nexapay/tests/e2e/rental-availability.spec.js`
32. `.production-nexapay/tests/e2e/stay-host-to-booking.spec.js`
33. `.production-nexapay/tests/integration/stay-booking.concurrency.test.js`
34. `tests/store-rental-create.test.jsx`
35. `tests/api/store-product-video.test.js`
36. `tests/unit/stay-host.service.test.js`
37. `tests/api/withdrawals-route.test.js`

Summary: 346 test files passed, 37 failed; 1640 tests passed, 89 failed.

## Lint errors

The baseline lint run produced 8 errors:

| File | Location | Rule | Error |
|---|---|---|---|
| `.production-nexapay/.next/server/chunks/2023.js` | 15:309679 | `react/display-name` | Component definition is missing display name |
| `.production-nexapay/.next/server/chunks/3240.js` | 56:7045 | `react/display-name` | Component definition is missing display name |
| `.production-nexapay/.next/server/chunks/7298.js` | 1:5295 | `react/display-name` | Component definition is missing display name |
| `.production-nexapay/.next/server/instrumentation.js` | 207:22562 | `react/display-name` | Component definition is missing display name |
| `.production-nexapay/.next/server/middleware.js` | 452:49408 | `react/display-name` | Component definition is missing display name |
| `.production-nexapay/.next/static/chunks/4402-fb5500ce72c351ef.js` | 1:5306 | `react/display-name` | Component definition is missing display name |
| `.production-nexapay/.next/static/chunks/main-6352985b55814aae.js` | 9:76462 | `react/display-name` | Component definition is missing display name |
| `.production-nexapay/tmp_neon_query.cjs` | 1:1 | parsing | `'import' and 'export' may appear only with sourceType: module` |
