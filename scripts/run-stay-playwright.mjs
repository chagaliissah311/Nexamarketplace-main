import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { randomUUID } from "node:crypto";
import { createClerkClient } from "@clerk/backend";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const testEnvPath = path.join(root, ".env.test");
const clerkEnvPath = path.join(root, ".env.stay-playwright");
const cacheDir = path.join(os.homedir(), ".cache", "nexafriqa-stay-e2e");
const ownerState = path.join(cacheDir, "host.json");
const guestState = path.join(cacheDir, "guest.json");
const disposableGuestUserPath = path.join(cacheDir, "disposable-guest-user-id");

function fail(message) {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

function normalizedHost(value) {
  const host = value.includes("://") ? new URL(value).hostname : new URL(`https://${value}`).hostname;
  return host.toLowerCase().replace(/-pooler(?=\.|$)/, "");
}

function readSafeEnvFile(filePath, expectedKeys, label) {
  if (!fs.existsSync(filePath)) fail(`Missing ${label} configuration.`);
  const values = dotenv.parse(fs.readFileSync(filePath));
  if (Object.keys(values).sort().join(",") !== [...expectedKeys].sort().join(",")) {
    fail(`${label} must contain only its documented settings.`);
  }
  return values;
}

const testConfig = readSafeEnvFile(
  testEnvPath,
  ["STAY_CONCURRENCY_TEST_ALLOWED_HOST", "STAY_CONCURRENCY_TEST_DATABASE_URL"],
  ".env.test",
);
const authConfig = readSafeEnvFile(
  clerkEnvPath,
  ["CLERK_SECRET_KEY", "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY"],
  ".env.stay-playwright",
);

let testHost;
try {
  testHost = normalizedHost(testConfig.STAY_CONCURRENCY_TEST_DATABASE_URL);
  if (!testHost || testHost !== normalizedHost(testConfig.STAY_CONCURRENCY_TEST_ALLOWED_HOST)) {
    fail("Stay Playwright database host does not match its explicit allowlist.");
  }
} catch {
  fail("Stay Playwright database configuration is invalid.");
}

const databaseUrlKeys = /^(?:DATABASE_URL|DIRECT_URL|SHADOW_DATABASE_URL|.*_DATABASE_URL|.*_DB_URL)$/i;
try {
  for (const [key, value] of Object.entries(process.env)) {
    if (key !== "STAY_CONCURRENCY_TEST_DATABASE_URL"
        && databaseUrlKeys.test(key) && value && normalizedHost(value) === testHost) {
      fail("Stay Playwright test host matches a configured application database host.");
    }
  }
} catch {
  fail("Could not safely verify the stay Playwright database endpoint.");
}

const [mode, role, ...options] = process.argv.slice(2);
const shouldCreateDisposableGuest = mode === "auth" && role === "guest"
  && options.length === 1 && options[0] === "--create-disposable";
if (!["auth", "test"].includes(mode)
    || (mode === "auth" && !["host", "guest"].includes(role))
    || (mode === "auth" && role === "host" && options.length > 0)
    || (mode === "auth" && role === "guest" && options.length > 0 && !shouldCreateDisposableGuest)) {
  fail("Use 'auth host', 'auth guest [--create-disposable]', or 'test --confirm-test-database-writes'.");
}
if (mode === "test" && (role !== "--confirm-test-database-writes" || options.length > 0)) {
  fail("The Playwright journey writes test data; pass --confirm-test-database-writes explicitly.");
}

const outputDir = path.join(cacheDir, "test-results");
const secretValues = [
  testConfig.STAY_CONCURRENCY_TEST_DATABASE_URL,
  testConfig.STAY_CONCURRENCY_TEST_ALLOWED_HOST,
  authConfig.CLERK_SECRET_KEY,
  authConfig.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
  new URL(testConfig.STAY_CONCURRENCY_TEST_DATABASE_URL).username,
  new URL(testConfig.STAY_CONCURRENCY_TEST_DATABASE_URL).password,
  new URL(testConfig.STAY_CONCURRENCY_TEST_DATABASE_URL).hostname,
];
function redact(text) {
  let safe = text.replace(/\bpostgres(?:ql)?:\/\/[^\s"'`]+/gi, "[REDACTED DATABASE URL]");
  safe = safe.replace(/\buser_[A-Za-z0-9]+\b/g, "[REDACTED USER]");
  for (const secret of secretValues) {
    if (secret) {
      safe = safe.replaceAll(secret, "[REDACTED]");
      safe = safe.replaceAll(encodeURIComponent(secret), "[REDACTED]");
    }
  }
  return safe;
}

function allocatePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close((error) => error ? reject(error) : resolve(port));
    });
  });
}

function savedStateOrigin(statePath) {
  const state = JSON.parse(fs.readFileSync(statePath, "utf8"));
  const origin = state.origins?.find((entry) => typeof entry.origin === "string")?.origin;
  if (!origin) throw new Error("Saved browser state has no local app origin.");
  const parsed = new URL(origin);
  if (parsed.protocol !== "http:" || parsed.hostname !== "localhost" || !parsed.port) {
    throw new Error("Saved browser state origin is not the expected local app.");
  }
  return parsed.origin;
}

async function assertPortAvailable(port) {
  await new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => {
      server.close((error) => error ? reject(error) : resolve());
    });
  });
}

function createSafeProjectMirror(tempRoot) {
  const excluded = new Set([".git", ".next", "node_modules", "test-results", "playwright-report", ".turbo", ".vercel"]);
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    if (entry.name.startsWith(".env") || excluded.has(entry.name)) continue;
    const source = path.join(root, entry.name);
    const destination = path.join(tempRoot, entry.name);
    if (entry.isSymbolicLink()) continue;
    fs.cpSync(source, destination, {
      recursive: entry.isDirectory(),
      filter(sourcePath) {
        const name = path.basename(sourcePath);
        if (name.startsWith(".env") || excluded.has(name)) return false;
        try {
          return !fs.lstatSync(sourcePath).isSymbolicLink();
        } catch {
          return false;
        }
      },
    });
  }
  fs.symlinkSync(path.join(root, "node_modules"), path.join(tempRoot, "node_modules"), "dir");
}

function makeChildEnv(baseURL, guestTicket) {
  const env = {
    PATH: process.env.PATH || "",
    HOME: os.homedir(),
    TMPDIR: os.tmpdir(),
    LANG: process.env.LANG || "C.UTF-8",
    NODE_ENV: "development",
    NEXT_TELEMETRY_DISABLED: "1",
    DOTENV_CONFIG_PATH: "/dev/null",
    DATABASE_URL: testConfig.STAY_CONCURRENCY_TEST_DATABASE_URL,
    DATABASE_CONNECT_TIMEOUT_SECONDS: "30",
    STAY_CONCURRENCY_TEST_DATABASE_URL: testConfig.STAY_CONCURRENCY_TEST_DATABASE_URL,
    STAY_CONCURRENCY_TEST_ALLOWED_HOST: testConfig.STAY_CONCURRENCY_TEST_ALLOWED_HOST,
    CLERK_SECRET_KEY: authConfig.CLERK_SECRET_KEY,
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: authConfig.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
    STAY_PAYMENT_MODE: "mock",
    PLAYWRIGHT_BASE_URL: baseURL,
    PLAYWRIGHT_STAY_OWNER_STATE: ownerState,
    PLAYWRIGHT_STAY_GUEST_STATE: guestState,
    PLAYWRIGHT_OUTPUT_DIR: outputDir,
    PLAYWRIGHT_STAY_NONPROD_CONFIRMED: "1",
    PLAYWRIGHT_ALLOW_DB_WRITES: mode === "test" ? "1" : "0",
  };
  if (guestTicket) env.PLAYWRIGHT_STAY_GUEST_TICKET = guestTicket;
  return env;
}

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "nexafriqa-stay-playwright-"));
let serverProcess;
let serverOutput = [];
const maxCapturedBytes = 2_000_000;

function capture(chunks, counter, chunk) {
  if (counter.bytes < maxCapturedBytes) {
    chunks.push(chunk);
    counter.bytes += chunk.length;
  }
}

async function waitForServer(port) {
  const deadline = Date.now() + 180_000;
  while (Date.now() < deadline) {
    if (serverProcess.exitCode !== null) throw new Error("Local test server stopped before readiness.");
    const connected = await new Promise((resolve) => {
      const socket = net.connect({ host: "localhost", port });
      socket.once("connect", () => {
        socket.destroy();
        resolve(true);
      });
      socket.once("error", () => resolve(false));
    });
    if (connected) return;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error("Local test server did not accept connections before the timeout.");
}

async function runProcess(command, args, cwd, env) {
  const child = spawn(command, args, { cwd, env, stdio: ["ignore", "pipe", "pipe"] });
  const chunks = [];
  const count = { bytes: 0 };
  child.stdout.on("data", (chunk) => capture(chunks, count, chunk));
  child.stderr.on("data", (chunk) => capture(chunks, count, chunk));
  const code = await new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("close", resolve);
  });
  const text = Buffer.concat(chunks).toString();
  return { code, text };
}

function installBrowserAuthCaptureRoute(tempRoot, token, statePath, baseURL) {
  const routeDir = path.join(tempRoot, "app", "api", "stay-playwright-auth", token);
  fs.mkdirSync(routeDir, { recursive: true });
  const routeSource = `
import fs from "node:fs";

const expectedOrigin = ${JSON.stringify(baseURL)};
const statePath = ${JSON.stringify(statePath)};

export async function POST(request) {
  if (request.headers.get("origin") !== expectedOrigin) {
    return new Response(null, { status: 403 });
  }
  const text = await request.text();
  if (Buffer.byteLength(text) > 2_000_000) {
    return new Response(null, { status: 413 });
  }
  let state;
  try {
    state = JSON.parse(text);
  } catch {
    return new Response(null, { status: 400 });
  }
  if (!state || !Array.isArray(state.cookies) || !Array.isArray(state.origins)) {
    return new Response(null, { status: 400 });
  }
  const cookieNames = new Set(state.cookies.map((cookie) => cookie?.name));
  for (const part of (request.headers.get("cookie") || "").split(";")) {
    const cookie = part.trim();
    const separator = cookie.indexOf("=");
    if (separator < 1) continue;
    const name = cookie.slice(0, separator);
    if (cookieNames.has(name)) continue;
    state.cookies.push({
      name,
      value: cookie.slice(separator + 1),
      domain: new URL(expectedOrigin).hostname,
      path: "/",
      expires: -1,
      httpOnly: true,
      secure: false,
      sameSite: "Lax",
    });
  }
  try {
    fs.mkdirSync(${JSON.stringify(cacheDir)}, { recursive: true, mode: 0o700 });
    fs.writeFileSync(statePath, JSON.stringify(state), { flag: "wx", mode: 0o600 });
    fs.chmodSync(statePath, 0o600);
  } catch {
    return new Response(null, { status: 409 });
  }
  return Response.json({ saved: true });
}
`;
  fs.writeFileSync(path.join(routeDir, "route.js"), routeSource, { flag: "wx", mode: 0o600 });
}

function installGuestTicketRoute(tempRoot, token, baseURL) {
  const routeDir = path.join(tempRoot, "app", "api", "stay-playwright-ticket", token);
  fs.mkdirSync(routeDir, { recursive: true });
  const routeSource = `
const expectedOrigin = ${JSON.stringify(baseURL)};
let served = false;

export async function POST(request) {
  if (request.headers.get("origin") !== expectedOrigin) {
    return new Response(null, { status: 403 });
  }
  if (served) return new Response(null, { status: 410 });
  const ticket = process.env.PLAYWRIGHT_STAY_GUEST_TICKET;
  if (!ticket) return new Response(null, { status: 503 });
  served = true;
  return Response.json({ ticket });
}
`;
  fs.writeFileSync(path.join(routeDir, "route.js"), routeSource, { flag: "wx", mode: 0o600 });
}

async function createDisposableGuest() {
  if (fs.existsSync(disposableGuestUserPath)) {
    throw new Error("A disposable Clerk guest already exists; run the guarded journey before creating another.");
  }
  const clerk = createClerkClient({ secretKey: authConfig.CLERK_SECRET_KEY });
  const suffix = randomUUID().replaceAll("-", "").slice(0, 18);
  const user = await clerk.users.createUser({
    username: `stay-e2e-${suffix}`,
    emailAddress: [`stay-e2e-${suffix}@example.com`],
    firstName: "Stay E2E Guest",
    skipPasswordRequirement: true,
  });
  try {
    const signInToken = await clerk.signInTokens.createSignInToken({ userId: user.id, expiresInSeconds: 600 });
    return { userId: user.id, ticket: signInToken.token };
  } catch {
    await clerk.users.deleteUser(user.id).catch(() => {});
    throw new Error("Could not prepare a one-time sign-in for the disposable development guest.");
  }
}

async function waitForBrowserAuthState(role, statePath, token, baseURL) {
  if (fs.existsSync(statePath)) {
    throw new Error(`The ${role} auth state already exists; refusing to overwrite it.`);
  }
  process.stdout.write(`Open ${baseURL}/sign-in and sign in as the test ${role}.\n`);
  process.stdout.write(`After sign-in, run the local browser-state capture against /api/stay-playwright-auth/${token}.\n`);
  const deadline = Date.now() + 10 * 60_000;
  while (Date.now() < deadline) {
    if (fs.existsSync(statePath)) {
      process.stdout.write(`Saved ${role} browser auth state outside the repository.\n`);
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`Timed out waiting for the ${role} sign-in capture.`);
}

async function captureDisposableGuestState(baseURL, ticketPath, statePath, expectedUserId) {
  const { chromium } = await import("@playwright/test");
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(baseURL, { waitUntil: "domcontentloaded", timeout: 180_000 });
    await page.waitForFunction(() => Boolean(window.Clerk?.client?.signIn?.create), null, { timeout: 60_000 });
    const ticketSignInStarted = await page.evaluate(async (path) => {
      const response = await fetch(path, { method: "POST" });
      if (!response.ok) return false;
      const { ticket } = await response.json();
      const signIn = await window.Clerk.client.signIn.create({ strategy: "ticket", ticket });
      if (signIn.status !== "complete" || !signIn.createdSessionId) return false;
      await window.Clerk.setActive({ session: signIn.createdSessionId, navigate: async () => {} });
      return true;
    }, ticketPath);
    if (!ticketSignInStarted) throw new Error("Ticket sign-in was not completed.");
    await page.waitForFunction(
      (userId) => window.Clerk?.user?.id === userId,
      expectedUserId,
      { timeout: 60_000 },
    );
    await context.storageState({ path: statePath });
    fs.chmodSync(statePath, 0o600);
  } catch {
    throw new Error("Could not capture the disposable development guest browser state.");
  } finally {
    await browser.close();
  }
}

async function deleteClerkUser(userId) {
  const clerk = createClerkClient({ secretKey: authConfig.CLERK_SECRET_KEY });
  await clerk.users.deleteUser(userId);
}

let disposableGuest;
let keepDisposableGuest = false;
let guestTicketRouteToken;
let runnerStage = "initializing the isolated test app";
try {
  fs.mkdirSync(cacheDir, { recursive: true, mode: 0o700 });
  fs.chmodSync(cacheDir, 0o700);
  fs.mkdirSync(outputDir, { recursive: true, mode: 0o700 });
  fs.chmodSync(outputDir, 0o700);
  const existingOrigin = mode === "test" && fs.existsSync(ownerState)
    ? savedStateOrigin(ownerState)
    : mode === "auth" && role === "guest" && fs.existsSync(ownerState)
      ? savedStateOrigin(ownerState)
      : undefined;
  const port = existingOrigin ? Number(new URL(existingOrigin).port) : await allocatePort();
  if (existingOrigin) await assertPortAvailable(port);
  const baseURL = existingOrigin || `http://localhost:${port}`;
  createSafeProjectMirror(tempRoot);
  let authCapture;
  let guestTicket;
  if (mode === "auth") {
    const statePath = role === "host" ? ownerState : guestState;
    const capturePath = role === "guest" ? `${statePath}.pending-${randomUUID()}` : statePath;
    authCapture = { token: randomUUID(), statePath, capturePath };
    installBrowserAuthCaptureRoute(tempRoot, authCapture.token, capturePath, baseURL);
    if (shouldCreateDisposableGuest) {
      runnerStage = "creating the disposable Clerk development guest";
      disposableGuest = await createDisposableGuest();
      fs.writeFileSync(disposableGuestUserPath, disposableGuest.userId, { flag: "wx", mode: 0o600 });
      fs.chmodSync(disposableGuestUserPath, 0o600);
      guestTicket = disposableGuest.ticket;
      secretValues.push(disposableGuest.userId, guestTicket);
      guestTicketRouteToken = randomUUID();
      secretValues.push(guestTicketRouteToken);
      installGuestTicketRoute(tempRoot, guestTicketRouteToken, baseURL);
    }
  }
  runnerStage = "starting the local test app";
  const childEnv = makeChildEnv(baseURL, guestTicket);
  const nextCli = path.join(root, "node_modules", "next", "dist", "bin", "next");
  serverProcess = spawn(process.execPath, [nextCli, "dev", tempRoot, "--webpack", "--hostname", "localhost", "--port", String(port)], {
    cwd: tempRoot,
    env: childEnv,
    stdio: ["ignore", "pipe", "pipe"],
  });
  const serverCounter = { bytes: 0 };
  serverProcess.stdout.on("data", (chunk) => capture(serverOutput, serverCounter, chunk));
  serverProcess.stderr.on("data", (chunk) => capture(serverOutput, serverCounter, chunk));
  await waitForServer(port);

  if (mode === "auth") {
    if (disposableGuest) {
      await captureDisposableGuestState(
        baseURL,
        `/api/stay-playwright-ticket/${guestTicketRouteToken}`,
        authCapture.capturePath,
        disposableGuest.userId,
      );
      process.stdout.write("Saved disposable guest browser auth state outside the repository.\n");
    } else {
      await waitForBrowserAuthState(role, authCapture.capturePath, authCapture.token, baseURL);
    }
    if (authCapture.capturePath !== authCapture.statePath) {
      fs.renameSync(authCapture.capturePath, authCapture.statePath);
      fs.chmodSync(authCapture.statePath, 0o600);
    }
    if (disposableGuest) {
      keepDisposableGuest = true;
    }
  } else {
    if (!fs.existsSync(ownerState) || !fs.existsSync(guestState)) {
      throw new Error("Create both host and guest browser states with 'auth host' and 'auth guest' first.");
    }
    if (savedStateOrigin(guestState) !== baseURL) {
      throw new Error("Host and guest auth states must share one local app origin; capture the guest state again.");
    }
    if (fs.existsSync(disposableGuestUserPath)) {
      secretValues.push(fs.readFileSync(disposableGuestUserPath, "utf8").trim());
    }
    const playwrightCli = path.join(root, "node_modules", "@playwright", "test", "cli.js");
    const result = await runProcess(process.execPath, [playwrightCli, "test", "tests/e2e/stay-host-to-booking.spec.js", "--project=desktop-chrome"], tempRoot, childEnv);
    process.stdout.write(redact(result.text));
    if (result.code !== 0) {
      process.stderr.write(`Playwright failed. Traces and screenshots, if produced, are under ${outputDir}.\n`);
      process.exitCode = typeof result.code === "number" ? result.code : 1;
    }
  }
} catch (error) {
  const clerkCodes = Array.isArray(error?.errors) ? error.errors.map((item) => item?.code).filter(Boolean).join(",") : "";
  const details = [error?.name, error?.code, clerkCodes, Number.isInteger(error?.status) ? `HTTP ${error.status}` : null].filter(Boolean).join(", ");
  const message = typeof error?.message === "string" && error.message ? redact(error.message) : "No safe error message was available.";
  process.stderr.write(`Stay Playwright runner failed while ${runnerStage}: ${message}${details ? ` (${details})` : ""}\n`);
  process.exitCode = 1;
} finally {
  if (serverProcess && serverProcess.exitCode === null) {
    serverProcess.kill("SIGTERM");
    await new Promise((resolve) => serverProcess.once("close", resolve));
  }
  if (serverOutput.length) {
    const text = redact(Buffer.concat(serverOutput).toString());
    if (process.exitCode && text) process.stderr.write(text);
  }
  if (fs.existsSync(tempRoot) && path.dirname(tempRoot) === os.tmpdir() && path.basename(tempRoot).startsWith("nexafriqa-stay-playwright-")) {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
  if (disposableGuest && !keepDisposableGuest) {
    try {
      await deleteClerkUser(disposableGuest.userId);
      fs.rmSync(disposableGuestUserPath, { force: true });
    } catch {
      process.stderr.write("Could not delete the un-captured disposable development guest from Clerk.\n");
      process.exitCode = 1;
    }
  }
  if (mode === "test" && fs.existsSync(disposableGuestUserPath)) {
    const userId = fs.readFileSync(disposableGuestUserPath, "utf8").trim();
    try {
      await deleteClerkUser(userId);
      fs.rmSync(disposableGuestUserPath);
      fs.rmSync(guestState, { force: true });
      process.stdout.write("Deleted the disposable development guest after the browser run.\n");
    } catch {
      process.stderr.write("Could not delete the disposable development guest; remove it from the Clerk development dashboard.\n");
      process.exitCode = 1;
    }
  }
}
