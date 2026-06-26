import * as Sentry from "@sentry/nextjs";
import logger from "./logger";

const SENTRY_DSN = process.env.SENTRY_DSN;
const isDev = process.env.NODE_ENV !== "production";

export function initSentry() {
  if (!SENTRY_DSN) {
    if (isDev) {
      logger.info("SENTRY_DSN not set — Sentry is disabled. Set SENTRY_DSN to enable error tracking.");
    }
    return;
  }

  Sentry.init({
    dsn: SENTRY_DSN,
    environment: process.env.VERCEL_ENV || process.env.NODE_ENV || "development",
    tracesSampleRate: isDev ? 1.0 : 0.1,
    replaysSessionSampleRate: isDev ? 1.0 : 0.01,
    replaysOnErrorSampleRate: 1.0,
    beforeSend(event, hint) {
      const err = hint?.originalException;
      if (err instanceof Error) {
        logger.error(
          { event: "sentry.capture", error: { message: err.message, stack: err.stack } },
          `[sentry] ${err.message}`
        );
      }
      return event;
    },
  });
}

export function captureException(error, context = {}) {
  if (!SENTRY_DSN) {
    logger.error({ error: { message: error.message, stack: error.stack }, ...context }, "[exception]");
    return;
  }
  Sentry.captureException(error, { contexts: { extra: context } });
}

export function captureMessage(message, level = "info", context = {}) {
  if (!SENTRY_DSN) {
    logger[level]({ ...context }, `[message] ${message}`);
    return;
  }
  Sentry.captureMessage(message, level, { contexts: { extra: context } });
}

export function setUser(user) {
  if (!SENTRY_DSN) return;
  Sentry.setUser(user);
}

export function startSpan(name, fn) {
  if (!SENTRY_DSN) return fn();
  return Sentry.startSpan({ name }, fn);
}

const sentryClient = { initSentry, captureException, captureMessage, setUser, startSpan };
export default sentryClient;
