# Production Environment Verification
**Purpose:** Pre-flight checks before deploying to production  
**Run:** Locally or in CI before `npm run build` / deploy

## Required Environment Variables

### Core
- [ ] `DATABASE_URL` — production Postgres/Neon connection with `sslmode=require` or `verify-full`
- [ ] `DIRECT_URL` — direct DB connection for Prisma migrations
- [ ] `NEXT_PUBLIC_BASE_URL` — production domain (no `localhost` or `example.com`)
- [ ] `NODE_ENV=production`

### Auth
- [ ] `CLERK_SECRET_KEY` — starts with `sk_live_` or production secret
- [ ] `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` — starts with `pk_live_`
- [ ] `CLERK_WEBHOOK_SECRET` — webhook signing secret
- [ ] `SIGNING_SECRET` — app signing secret (32+ random chars)

### Payments (M-Pesa)
- [ ] `MPESA_CONSUMER_KEY` — production consumer key
- [ ] `MPESA_CONSUMER_SECRET` — production consumer secret
- [ ] `MPESA_SHORTCODE` — production shortcode
- [ ] `MPESA_PASSKEY` — production passkey
- [ ] `MPESA_ENVIRONMENT=production`
- [ ] `MPESA_CALLBACK_URL` — production callback URL
- [ ] `MPESA_CALLBACK_SECRET` — 32+ char random string, NOT placeholder
- [ ] `INTERNAL_SERVICE_SECRET` — 32+ char random string

### Storage / CDN
- [ ] `IMAGEKIT_PUBLIC_KEY` — production key
- [ ] `IMAGEKIT_PRIVATE_KEY` — production key
- [ ] `IMAGEKIT_URL_ENDPOINT` — production endpoint
- [ ] `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` / `R2_BUCKET_NAME` / `R2_ENDPOINT`

### Cache / Rate Limiting
- [ ] `UPSTASH_REDIS_REST_URL` — production Redis URL
- [ ] `UPSTASH_REDIS_REST_TOKEN` — production Redis token

### Observability
- [ ] `SENTRY_DSN` — production Sentry DSN
- [ ] `LOG_LEVEL=info` or `warn` (not `debug` in production)
- [ ] `ADMIN_EMAIL` — production admin email

### Inngest
- [ ] `INNGEST_SIGNING_KEY` — production signing key

## Verification Steps

```bash
# 1. Confirm no placeholder secrets remain
node -e "
const fs = require('fs');
const env = fs.readFileSync('.env', 'utf8');
const placeholders = [
  'replace_with_strong_random_32_char_value_using_openssl_rand',
  'your_mpesa_consumer_key',
  'your_mpesa_consumer_secret',
  'your_mpesa_passkey',
  'sk_test_',
  'pk_test_',
  'example.com',
  'localhost',
];
const found = placeholders.filter(p => env.includes(p));
if (found.length) {
  console.error('Placeholder values found:', found);
  process.exit(1);
}
console.log('No placeholder values detected.');
"

# 2. Verify MPESA_CALLBACK_SECRET strength
node -e "
const secret = process.env.MPESA_CALLBACK_SECRET || '';
if (secret.length < 32) {
  console.error('MPESA_CALLBACK_SECRET must be at least 32 characters');
  process.exit(1);
}
console.log('MPESA_CALLBACK_SECRET length:', secret.length);
"

# 3. Verify production mode
node -e "
if (process.env.NODE_ENV !== 'production') {
  console.error('NODE_ENV must be production');
  process.exit(1);
}
console.log('NODE_ENV:', process.env.NODE_ENV);
"

# 4. Verify DB connectivity
npx prisma migrate status

# 5. Run build
npm run build
```

## Rollback Checklist
- [ ] Previous production tag/commit identified
- [ ] Database migration rollback script ready (`npx prisma migrate resolve --rolled-back <name>`)
- [ ] Feature flags documented (if any)
- [ ] On-call contact identified
