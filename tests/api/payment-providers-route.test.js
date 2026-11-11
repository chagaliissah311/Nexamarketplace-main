import { afterEach, describe, expect, it, vi } from "vitest";

import { GET } from "@/app/api/payment-providers/route.js";

const providerEnvKeys = [
  "PAYHERO_BASIC_AUTH_TOKEN",
  "BASIC_AUTH_TOKEN",
  "PAYHERO_API_USERNAME",
  "PAYHERO_API_PASSWORD",
  "API_USERNAME",
  "API_PASSWORD",
  "PAYHERO_CHANNEL_ID",
  "PAYMENT_CHANNEL_ID",
];

describe("public payment provider availability", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("returns only configured provider names without leaking credentials", async () => {
    for (const key of providerEnvKeys) vi.stubEnv(key, "");
    vi.stubEnv("PAYHERO_BASIC_AUTH_TOKEN", "private-payhero-token");
    vi.stubEnv("PAYHERO_CHANNEL_ID", "123");

    const response = await GET();
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(JSON.parse(body)).toEqual({ providers: ["PAYHERO"] });
    expect(body).not.toContain("private");
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("does not advertise a provider with incomplete configuration", async () => {
    for (const key of providerEnvKeys) vi.stubEnv(key, "");

    const response = await GET();

    await expect(response.json()).resolves.toEqual({ providers: [] });
  });
});
