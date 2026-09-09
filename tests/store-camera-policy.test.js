import { expect, it, vi } from "vitest";
vi.mock("@sentry/nextjs", () => ({ withSentryConfig: config => config }));
import config from "../next.config.mjs";

it("allows same-origin camera use after navigation to store creation", async () => {
  const rules = await config.headers();
  const policy = rules.find(rule => rule.source === "/(.*)").headers.find(header => header.key === "Permissions-Policy");
  expect(policy.value).toBe("camera=(self), microphone=(), geolocation=()");
});
