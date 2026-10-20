import { describe, expect, it } from "vitest";
import { getMpesaCallbackConfigIssue } from "@/lib/mpesaSecurity";

describe("M-Pesa callback configuration", () => {
  it("fails closed in production when the IP allowlist is missing", () => {
    expect(getMpesaCallbackConfigIssue({ NODE_ENV: "production", MPESA_CALLBACK_SECRET: "secure-secret" }))
      .toMatch(/MPESA_IP_ALLOWLIST/);
  });

  it("fails closed in production when the callback secret is missing", () => {
    expect(getMpesaCallbackConfigIssue({ NODE_ENV: "production", MPESA_IP_ALLOWLIST: "196.201.214.200" }))
      .toMatch(/MPESA_CALLBACK_SECRET/);
  });

  it("allows empty callback settings only outside production", () => {
    expect(getMpesaCallbackConfigIssue({ NODE_ENV: "development" })).toBeNull();
  });
});
