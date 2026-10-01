// This file configures the initialization of Sentry for edge features (middleware, edge routes, and so on).
// The config you add here will be used whenever one of the edge features is loaded.
// Note that this config is unrelated to the Vercel Edge Runtime and is also required when running locally.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from "@sentry/nextjs";

const configuredSampleRate = Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? 0.1);
const tracesSampleRate = Number.isFinite(configuredSampleRate) ? Math.min(1, Math.max(0, configuredSampleRate)) : 0.1;

Sentry.init({
  dsn: "https://936804318845fc5df280c3a3b973491b@o4511581382967296.ingest.us.sentry.io/4511581390700544",
  enabled: process.env.NODE_ENV === "production",

  // Define how likely traces are sampled. Adjust this value in production, or use tracesSampler for greater control.
  tracesSampleRate,

  // Enable logs to be sent to Sentry
  enableLogs: true,

  sendDefaultPii: false,
});
