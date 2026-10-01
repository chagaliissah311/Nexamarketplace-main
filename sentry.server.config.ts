// This file configures the initialization of Sentry on the server.
// The config you add here will be used whenever the server handles a request.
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
