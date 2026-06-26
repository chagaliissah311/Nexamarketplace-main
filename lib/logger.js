import pino from "pino";

const isDev = process.env.NODE_ENV !== "production";

export const logger = pino({
  level: process.env.LOG_LEVEL || (isDev ? "debug" : "info"),
  formatter: isDev
    ? (log) => ({
        level: log.level,
        msg: log.msg,
        time: new Date().toISOString(),
        ...(log.req && { req: log.req }),
        ...(log.err && { err: { message: log.err.message, stack: log.err.stack } }),
        ...(log.extra && { extra: log.extra }),
      })
    : undefined,
  transport: isDev
    ? {
        target: "pino-pretty",
        options: {
          colorize: true,
          translateTime: "SYS:standard",
          ignore: "pid,hostname",
        },
      }
    : undefined,
  redact: ["password", "passkey", "secretKey", "consumerKey", "consumerSecret", "authorization"],
});

export function childLogger(context) {
  return logger.child({ context });
}

export default logger;
