import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const testEnvPath = path.join(root, ".env.test");

function normalizedHost(value) {
  return new URL(value).hostname.toLowerCase().replace(/-pooler(?=\.|$)/, "");
}

function fail(message) {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

if (!fs.existsSync(testEnvPath)) fail("Missing ignored .env.test configuration.");

const testConfig = dotenv.parse(fs.readFileSync(testEnvPath));
const expectedKeys = ["STAY_CONCURRENCY_TEST_ALLOWED_HOST", "STAY_CONCURRENCY_TEST_DATABASE_URL"].sort();
if (Object.keys(testConfig).sort().join(",") !== expectedKeys.join(",")) {
  fail(".env.test must contain only the two stay integration settings.");
}

let testHost;
let allowedHost;
try {
  testHost = normalizedHost(testConfig.STAY_CONCURRENCY_TEST_DATABASE_URL);
  allowedHost = testConfig.STAY_CONCURRENCY_TEST_ALLOWED_HOST.toLowerCase().replace(/-pooler(?=\.|$)/, "");
} catch {
  fail("Stay integration database configuration is invalid.");
}
if (!testHost || testHost !== allowedHost) fail("Stay integration database host does not match its allowlist.");

const isApplicationDatabaseUrl = (key) => key !== "STAY_CONCURRENCY_TEST_DATABASE_URL"
  && /^(?:DATABASE_URL|DIRECT_URL|SHADOW_DATABASE_URL|.*_DATABASE_URL|.*_DB_URL)$/i.test(key);
const productionUrls = Object.entries(process.env)
  .filter(([key]) => isApplicationDatabaseUrl(key))
  .map(([, value]) => value)
  .filter(Boolean);
try {
  if (productionUrls.some((url) => normalizedHost(url) === testHost)) {
    fail("Stay integration host matches a configured application database host.");
  }
} catch {
  fail("Could not safely verify the stay integration host.");
}

const childEnv = { ...process.env };
for (const key of Object.keys(childEnv)) {
  if (isApplicationDatabaseUrl(key)) {
    delete childEnv[key];
  }
  if (/^PG(?:HOST|PORT|DATABASE|USER|PASSWORD|SERVICE|PASSFILE|SSLMODE)$/i.test(key)) {
    delete childEnv[key];
  }
}
const requestedMode = process.argv[2];
if (requestedMode && !requestedMode.startsWith("-") && !["test", "status", "deploy", "cleanup-check"].includes(requestedMode)) {
  fail("Supported modes are 'test', 'status', 'deploy', and 'cleanup-check'.");
}
const mode = requestedMode && !requestedMode.startsWith("-") ? requestedMode : "test";
const vitestArgs = mode === "test"
  ? process.argv.slice(requestedMode === "test" ? 3 : 2)
  : [];
childEnv.DATABASE_URL = mode === "test" ? undefined : testConfig.STAY_CONCURRENCY_TEST_DATABASE_URL;
childEnv.DIRECT_URL = undefined;
childEnv.DOTENV_CONFIG_PATH = "/dev/null";
childEnv.STAY_CONCURRENCY_TEST_DATABASE_URL = testConfig.STAY_CONCURRENCY_TEST_DATABASE_URL;
childEnv.STAY_CONCURRENCY_TEST_ALLOWED_HOST = testConfig.STAY_CONCURRENCY_TEST_ALLOWED_HOST;

const command = mode === "status" || mode === "deploy"
  ? path.join(root, "node_modules", ".bin", "prisma")
  : process.execPath;
const args = mode === "status"
  ? ["migrate", "status", "--schema=prisma/schema.prisma"]
  : mode === "deploy"
    ? ["migrate", "deploy", "--schema=prisma/schema.prisma"]
    : mode === "cleanup-check"
    ? [path.join(root, "scripts", "check-stay-integration-fixtures.mjs")]
    : [path.join(root, "node_modules", "vitest", "vitest.mjs"), "run", path.join(root, "tests", "integration", "stay-booking.concurrency.test.js"), ...vitestArgs];
const child = spawn(command, args, {
  cwd: root,
  env: childEnv,
  stdio: ["inherit", "pipe", "pipe"],
});

const output = [];
child.stdout.on("data", (chunk) => output.push(chunk));
child.stderr.on("data", (chunk) => output.push(chunk));
child.on("error", () => fail("Could not start stay integration tests."));
child.on("close", (code) => {
  let text = Buffer.concat(output).toString();
  const password = new URL(testConfig.STAY_CONCURRENCY_TEST_DATABASE_URL).password;
  const testUrl = new URL(testConfig.STAY_CONCURRENCY_TEST_DATABASE_URL);
  text = text.replace(/\bpostgres(?:ql)?:\/\/[^\s"'`]+/gi, "[REDACTED DATABASE URL]");
  for (const secret of [
    testConfig.STAY_CONCURRENCY_TEST_DATABASE_URL,
    decodeURIComponent(password),
    testConfig.STAY_CONCURRENCY_TEST_ALLOWED_HOST,
    testUrl.hostname,
    testUrl.username,
  ]) {
    if (secret) text = text.replaceAll(secret, "[REDACTED]");
  }
  process.stdout.write(text);
  process.exitCode = code ?? 1;
});
