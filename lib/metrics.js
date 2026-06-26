import { NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
import logger from "@/lib/logger";

export function withRequestId(req) {
  const id =
    req.headers.get("x-request-id") ||
    req.headers.get("x-vercel-id") ||
    uuidv4();
  return id;
}

export async function measureAsync(fn, { req, label, extra = {} } = {}) {
  const requestId = withRequestId(req);
  const start = process.hrtime.bigint();
  const child = logger.child({
    req: { id: requestId, method: req?.method, url: req?.url },
    label,
    ...extra,
  });

  child.debug({ event: "start", label });

  let result;
  let error;

  try {
    result = await fn();
    return result;
  } catch (err) {
    error = err;
    throw err;
  } finally {
    const diff = process.hrtime.bigint() - start;
    const ms = Number(diff / 1_000_000);

    if (error) {
      child.error(
        { event: "error", durationMs: ms, error: { message: error.message, stack: error.stack } },
        `${label} failed in ${ms}ms`
      );
    } else {
      child.info({ event: "complete", durationMs: ms }, `${label} completed in ${ms}ms`);
    }
  }
}

export function measureSync(fn, { req, label, extra = {} } = {}) {
  const requestId = withRequestId(req);
  const start = process.hrtime.bigint();

  let result;
  let error;

  try {
    result = fn();
    return result;
  } catch (err) {
    error = err;
    throw err;
  } finally {
    const diff = process.hrtime.bigint() - start;
    const ms = Number(diff / 1_000_000);

    if (error) {
      logger.child({
        req: { id: requestId, method: req?.method, url: req?.url },
        label,
        ...extra,
      }).error(
        { event: "error", durationMs: ms, error: { message: error.message, stack: error.stack } },
        `${label} failed in ${ms}ms`
      );
    } else {
      logger
        .child({
          req: { id: requestId, method: req?.method, url: req?.url },
          label,
          ...extra,
        })
        .info({ event: "complete", durationMs: ms }, `${label} completed in ${ms}ms`);
    }
  }
}
