# NexaAfriqa Investor Pitch — Point Form

## 1. The Problem (30 seconds)

- The service economy still runs on chaos:
  - DJs, caterers, tutors, event planners find clients through Facebook comments, Instagram DMs, and WhatsApp groups.
  - Buyers vet strangers with no guarantees, no contracts, and no recourse.
  - Product e-commerce solved this 20 years ago. Services never got the infrastructure.
- Who loses the most:
  - Small providers: no invoicing, no scheduling, no discovery, no trust layer.
  - Buyers: wasted hours, no guarantees, payment risk, no dispute path.
- TAM signal:
  - Global gig economy projected at $450B+.
  - In Kenya alone, informal services move billions through informal channels with zero platform tax — yet.

## 2. Our Solution (30 seconds)

- NexaAfriqa is the operating system for service providers and service buyers.
- We give providers:
  - A verified storefront (not a Facebook page).
  - Scheduling, booking slots, and cart/checkout.
  - Reviews, ratings, and verified transaction history.
  - M-Pesa and card payouts — money hits their phone automatically.
- We give buyers:
  - Search, filters, and verified profiles.
  - Secure checkout with payment TTL and fraud detection.
  - Real order tracking, invoices, and disputes.
- The result: services become buyable online, without the buyer needing to “trust a stranger.”

## 3. Real Scenarios (Read these out loud — 1 minute)

### Scenario A: The DJ
- David DJs weddings in Nairobi. Today he posts reels, takes calls, negotiates via WhatsApp, and chases payments for 2 weeks.
- On NexaAfriqa:
  - He creates a store, uploads a portfolio, sets packages (MC, full DJ, sound hire).
  - A bride books him, pays M-Pesa, and a booking slot is locked instantly.
  - After the event, she leaves a verified review attached to a real order.
  - His vendor balance grows, and he withdraws to M-Pesa with one tap.
- The principle: David now runs a real business, not a side hustle.

### Scenario B: The Landlord / Rental Seeker
- Mary owns a bedsitter in Eldoret. She lists it on NexaAfriqa with viewing slots and a KES 200 viewing fee.
- A student from Nairobi wants to see it before signing a lease.
- She books a viewing slot, pays M-Pesa STK Push, and shows up at a confirmed time.
- Mary approves the viewing, the fee releases, and later the student books the unit through the same platform.
- The principle: housing rental becomes a structured, trackable transaction — not “call me on 07xx.”

### Scenario C: The Education Buyer
- A parent in Kisumu wants Form 4 Math past papers and a revision tutor for their child.
- On NexaAfriqa:
  - They browse institutions, open a course page, and find contributor-uploaded materials.
  - They add a tutoring session to cart, check out with M-Pesa, and download the PDF instantly through our secure proxy.
  - The contributor earns a split automatically.
- The principle: education materials and services get a marketplace, not a Telegram group.

### Scenario D: The Corporate Event Organiser
- An HR manager has a 3-day team retreat. They need:
  - A facilitator (contributor/tutor category)
  - Catering (store products)
  - Transport (rental category)
  - Venue (rental category)
  - They buy all four on NexaAfriqa in one checkout, track one order ID, and file one dispute if anything goes wrong.
- The principle: B2B services get the same checkout experience as B2C.

## 4. What We Built (Tech + Operations)

### Product Features (Live Now)
- **Multi-vertical marketplace**: physical products, digital downloads, Kenyan rentals, education institutions, contributors.
- **Store + approval workflow**: vendors apply, admin approves, stores go live. (Your `/create-store` → admin approval flow.)
- **Rental bookings with slots**: viewing fees, date picker, vendor approval, booking slots. (`/api/store/rentals/book`)
- **Education ladder**: institutions → courses → units → materials listing. (Code: `education/institution/[slug]/courses`)
- **Contributor economy**: upload mastery materials, set price, earn on every download.
- **Reviews & ratings**: only verified buyers can review. OEX-style trust layer.
- **Safe checkout**:
  - Item validation, self-order prevention, capacity checks for event tickets.
  - M-Pesa STK push with 15-minute payment TTL.
  - Fraud detection: amount mismatch tracking, payment expiration TTL.
- **Payouts & withdrawals**: vendor balance ledger, withdrawal requests, admin approval, M-Pesa disbursement.
- **Admin dashboard**: real-time revenue, order counts, store counts, contributor stats. (`/api/admin`)
- **Coupons & discounts**: per-user, new-user, public coupons with expiry.
- **Dispute system**: buyers open disputes, admin adjudicates.
- **Rate limiting + CSRF + middleware hardening**: production-grade request safety.
- **Newsletter, notifications, messaging**: buyer-vendor communication inside the platform.

### What To Add Next (The Ask Justifies These)
- **AI vendor onboarding**: auto-verify IDs, suggest store categories, generate descriptions from uploads.
- **Smart search with Algolia**: instant search across products, stores, rentals, contributors, institutions.
- **Calendar sync + reminders**: Google Calendar / Outlook sync for booking slots.
- **Insurance micro-products**: “book with confidence” add-on so buyers are covered if a vendor no-shows.
- **Vendor analytics dashboard**: conversion rate, booking source, earnings trend, repeat-customer rate.
- **Multi-city expansion engine**: admin tool to onboard city moderators, localized promos per county.
- **API + webhooks**: let wedding planners, corporate buyers, and affiliates embed NexaAfriqa into their own sites.

## 5. Business Model

- **Transaction fee**: we take a commission on every successful order.
  - Default modeled at ~10% platform fee on orders (see `platformFee` in schema).
  - Can vary by category: higher for rentals, lower for digital downloads.
- **M-Pesa float advantage**: we hold funds during the payment TTL window, improving cash conversion.
- **B2B contracts**: corporate retreats, institutional material licensing.
- **Data products**: anonymized trend reports for sponsors (“wedding bookings up 40% in Nairobi Q3”).

## 6. Defensibility

- **Local moats**:
  - Kenyan-specific flows (M-Pesa, sub-county addresses, `KENYAN_RENTAL_HOUSES` category, viewing fees).
  - Education vertical tied to Kenyan institutions (`/education/institution/[slug]`).
  - Contributor economy with PDF access keys and download tracking.
- **Unit economics**:
  - High-ticket transactions: rentals (KES 10K–200K), events (KES 5K–50K), education licensing.
  - Unlike 30-shilling affiliate clicks, every conversion is meaningful revenue.
- **Network effects**:
  - More vendors → more buyer trust → more buyers → better vendor economics.
  - Reviews, ratings, and verified orders compound over time.

## 7. Traction / Capability Signals

- Production-hardened stack:
  - Next.js 16, Turbopack, Clerk auth, Prisma + PostgreSQL, Upstash Redis.
  - Sentry for error tracking, Inngest for async jobs, Algolia for search.
  - Dockerised, pgbouncer-ready, CI/CD via Vercel.
- Operational tooling:
  - Full admin panel (`/admin/*`) for stores, orders, disputes, payouts, contributors, education.
  - Real-time logging, rate limiting, CSRF protection, payment TTL, fraud detection already live.
- What this means:
  - This is not a prototype. The hard parts (auth, payments, disputes, multi-tenant data, admin tooling) are already implemented.

## 8. The Ask

- **Immediate**: introductions to 2–3 angel investors who understand marketplace infrastructure and African fintech.
- **This quarter**: 3 category ambassadors to test affiliate/contributor programs.
- **Next milestone**: 1 pilot corporate partner to co-launch a “Small Business Summer” campaign in one city.

## 9. One-Liners (Memorise These)

- “We are Shopify for service providers, and TripAdvisor for buyers.”
- “Amazon solved products. We are solving services.”
- “Every great memory starts with a service provider. We are building the infrastructure behind those memories.”
- “The future of work is services, but the infrastructure is stuck in 2005.”
- “We don’t just list vendors. We turn them into businesses.”

## 10. The Villain (Use This to Unite the Room)

- “Right now, the service economy runs on chaos. A bride finds her photographer in a Facebook comment thread. A startup finds their workshop facilitator through a friend-of-a-friend. No contracts, no guarantees, no recourse. The big platforms either ignore services entirely or treat providers like disposable labor. We are fighting for the professionalization of the service class.”

## 11. Closing Ask Statements (End Every Meeting With This)

- **To investors**: “I need investors who want to own the rails of African services commerce — not just ride on top of it.”
- **To sponsors**: “This isn’t charity. This is a marketing channel where your brand is woven into the success of local businesses and memorable life events.”
- **To marketers**: “Your audience is already spending this money. We just make it safer — and we pay you to tell them that.”
