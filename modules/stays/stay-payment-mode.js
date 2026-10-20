function endpointHost(value) {
  const parsed = new URL(value.includes("://") ? value : `https://${value}`);
  return parsed.hostname.toLowerCase().replace(/-pooler(?=\.|$)/, "");
}

export function isStayMockPaymentEnabled(env = process.env) {
  if (env.STAY_PAYMENT_MODE !== "mock") return false;
  if (env.NODE_ENV === "production") {
    throw new Error("Mock stay payments are unavailable in production.");
  }

  try {
    const testHost = endpointHost(env.STAY_CONCURRENCY_TEST_DATABASE_URL);
    const databaseHost = endpointHost(env.DATABASE_URL);
    const allowedHost = endpointHost(env.STAY_CONCURRENCY_TEST_ALLOWED_HOST);
    if (!testHost || testHost !== allowedHost || databaseHost !== allowedHost) {
      throw new Error("Mock stay payments require the allow-listed test database.");
    }
  } catch {
    throw new Error("Mock stay payments require the allow-listed test database.");
  }

  return true;
}
