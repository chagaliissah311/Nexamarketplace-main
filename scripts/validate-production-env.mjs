import "dotenv/config";

const required = [
  "DATABASE_URL",
  "DIRECT_URL",
  "NEXT_PUBLIC_BASE_URL",
  "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
  "CLERK_SECRET_KEY",
  "CLERK_WEBHOOK_SECRET",
  "SIGNING_SECRET",
  "MPESA_CONSUMER_KEY",
  "MPESA_CONSUMER_SECRET",
  "MPESA_SHORTCODE",
  "MPESA_PASSKEY",
  "MPESA_CALLBACK_URL",
  "MPESA_CALLBACK_SECRET",
  "INTERNAL_SERVICE_SECRET",
  "UPSTASH_REDIS_REST_URL",
  "UPSTASH_REDIS_REST_TOKEN",
  "SENTRY_DSN",
  "INNGEST_SIGNING_KEY",
];

const failures = [];
const value = (name) => String(process.env[name] || "").trim();

for (const name of required) {
  if (!value(name)) failures.push(`${name} is required`);
}

const baseUrl = value("NEXT_PUBLIC_BASE_URL");
if (baseUrl && (!baseUrl.startsWith("https://") || /localhost|example\.com/i.test(baseUrl))) {
  failures.push("NEXT_PUBLIC_BASE_URL must be the canonical HTTPS production URL");
}

if (value("MPESA_ENVIRONMENT") !== "production") {
  failures.push("MPESA_ENVIRONMENT must equal production");
}
if (value("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY") && !value("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY").startsWith("pk_live_")) {
  failures.push("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY must be a live Clerk key");
}
if (value("CLERK_SECRET_KEY") && !value("CLERK_SECRET_KEY").startsWith("sk_live_")) {
  failures.push("CLERK_SECRET_KEY must be a live Clerk key");
}

for (const name of ["SIGNING_SECRET", "MPESA_CALLBACK_SECRET", "INTERNAL_SERVICE_SECRET"]) {
  if (value(name) && value(name).length < 32) failures.push(`${name} must contain at least 32 characters`);
}

for (const name of ["DATABASE_URL", "DIRECT_URL"]) {
  const connection = value(name);
  if (connection && !/[?&]sslmode=(verify-full|require)(?:&|$)/i.test(connection)) {
    failures.push(`${name} must explicitly enable PostgreSQL TLS with sslmode=verify-full or sslmode=require`);
  }
}

if (failures.length) {
  console.error("Production environment validation failed:\n");
  failures.forEach((failure) => console.error(`- ${failure}`));
  process.exit(1);
}

console.log("Production environment validation passed.");
