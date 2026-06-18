<div align="center">

<h1>Nexa</h1>

<p>

<strong>Connecting the Creative Pulse.</strong>



A multi-vendor marketplace for creative service providers, built with Next.js and Tailwind CSS.

</p>

<p>

<a href="#"><img src="[https://img.shields.io/badge/License-MIT-blue?style=for-the-badge](https://img.shields.io/badge/License-MIT-blue?style=for-the-badge)" alt="License"></a>

<a href="#"><img src="[https://img.shields.io/badge/PRs-welcome-brightgreen.svg?style=for-the-badge](https://img.shields.io/badge/PRs-welcome-brightgreen.svg?style=for-the-badge)" alt="PRs Welcome"></a>

<a href="#"><img src="[https://img.shields.io/badge/Status-In%20Development-orange?style=for-the-badge](https://img.shields.io/badge/Status-In%20Development-orange?style=for-the-badge)" alt="Status"></a>

</p>

</div>

📖 Table of Contents


✨ Features

🛠️ Tech Stack

🚀 Getting Started

🤝 Contributing

📜 License



✨ Features


Creative Vendor Hub: Specialized profiles for dancers, DJs, scriptwriters, and other artists to showcase their portfolios and services.

Service Booking & Sales: Seamlessly book performances or purchase digital assets like scripts and mixes on a single platform.

Provider Dashboards: Dedicated tools for creatives to manage bookings, track earnings, and showcase their latest work.

Responsive Storefront: A high-performance UI optimized for discovering talent and creative content on any device.

Admin Oversight: Centralized panel to manage talent verification, handle commissions, and ensure platform quality.



🛠️ Tech Stack <a name="-tech-stack"></a>


Framework: Next.js (App Router)

Styling: Tailwind CSS

Icons: Lucide React

State Management: Redux Toolkit


🚀 Reliability & Deployment

- `ARCHITECTURE.md` documents the platform boundaries and reliability roadmap.
- `.github/workflows/ci.yml` validates PRs and merges with lint, tests, and build.
- `STATUS.md` provides a short deployment and operations checklist.
- `.github/workflows/k6-load-test.yml` can run the k6 baseline against a test environment (set `TEST_BASE_URL` in Secrets).
- `app/api/status/route.js` exposes a public uptime endpoint for external monitoring.
- `app/api/health/route.js` performs deeper backend readiness checks for admin access.
- Sentry support is configured in `next.config.mjs` and `lib/sentry.js`.

 Getting Started <a name="-getting-started"></a>s
