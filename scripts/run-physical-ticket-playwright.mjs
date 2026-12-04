import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
dotenv.config({ path: path.join(root, ".env.local") });

function fail(message) {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

function host(url) {
  return new URL(url).hostname.toLowerCase().replace(/-pooler(?=\.|$)/, "");
}

const applicationUrl = process.env.DATABASE_URL;
const testUrl = process.env.TEST_DATABASE_URL;
if (!applicationUrl || !testUrl) fail("Missing application or test database configuration.");

let applicationHost;
let testHost;
try {
  applicationHost = host(applicationUrl);
  testHost = host(testUrl);
} catch {
  fail("Database configuration is invalid.");
}
if (applicationHost === testHost) fail("TEST_DATABASE_URL matches DATABASE_URL.");

const secretValues = [applicationUrl, testUrl, new URL(applicationUrl).password, new URL(testUrl).password];
function redact(text) {
  let safe = text.replace(/\bpostgres(?:ql)?:\/\/[^\s"'`]+/gi, "[REDACTED DATABASE URL]");
  for (const secret of secretValues) {
    if (secret) safe = safe.replaceAll(secret, "[REDACTED]");
  }
  return safe;
}

function run(command, args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: root, env, stdio: ["inherit", "pipe", "pipe"] });
    let output = "";
    child.stdout.on("data", (chunk) => { output += chunk.toString(); });
    child.stderr.on("data", (chunk) => { output += chunk.toString(); });
    child.on("error", reject);
    child.on("close", (code) => {
      process.stdout.write(redact(output));
      resolve(code ?? 1);
    });
  });
}

const seedEnv = {
  ...process.env,
  DB_ENV: "dev",
  TEST_DATABASE_URL: testUrl,
  DATABASE_URL: applicationUrl,
  DIRECT_URL: process.env.DIRECT_URL || applicationUrl,
  DOTENV_CONFIG_PATH: "/dev/null",
};

const seedCode = await run(process.execPath, [path.join(root, "scripts", "seed-physical-tickets.mjs")], seedEnv);
if (seedCode !== 0) process.exit(seedCode);

const testEnv = {
  ...process.env,
  DATABASE_URL: testUrl,
  DIRECT_URL: testUrl,
  TEST_DATABASE_URL: testUrl,
  PLAYWRIGHT_APPLICATION_DATABASE_URL: applicationUrl,
  PHYSICAL_TICKETS_ENABLED: "true",
  PAYHERO_CALLBACK_URL: "http://localhost:3000/api/physical-tickets/payhero/callback",
  DOTENV_CONFIG_PATH: "/dev/null",
};

const testCode = await run(
  path.join(root, "node_modules", ".bin", "playwright"),
  ["test", "tests/e2e/physical-tickets.spec.js", "--project=desktop-chrome"],
  testEnv,
);
process.exit(testCode);
