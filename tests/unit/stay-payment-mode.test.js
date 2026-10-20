import { describe, expect, it } from "vitest";
import { isStayMockPaymentEnabled } from "@/modules/stays/stay-payment-mode.js";

const safeTestEnv = {
  NODE_ENV: "development",
  STAY_PAYMENT_MODE: "mock",
  STAY_CONCURRENCY_TEST_DATABASE_URL: "postgresql://test@stay-branch-pooler.example.test/db",
  STAY_CONCURRENCY_TEST_ALLOWED_HOST: "stay-branch.example.test",
  DATABASE_URL: "postgresql://test@stay-branch.example.test/db",
};

describe("stay mock payment mode", () => {
  it("allows the mode only for the explicitly allow-listed test endpoint", () => {
    expect(isStayMockPaymentEnabled(safeTestEnv)).toBe(true);
  });

  it("does not enable mock payments when the mode is not requested", () => {
    expect(isStayMockPaymentEnabled({ NODE_ENV: "production" })).toBe(false);
  });

  it("refuses to enable mock payments in production", () => {
    expect(() => isStayMockPaymentEnabled({ ...safeTestEnv, NODE_ENV: "production" })).toThrow("unavailable in production");
  });

  it("refuses an unlisted endpoint or an application database on another endpoint", () => {
    expect(() => isStayMockPaymentEnabled({
      ...safeTestEnv,
      STAY_CONCURRENCY_TEST_ALLOWED_HOST: "other-branch.example.test",
    })).toThrow("allow-listed test database");
    expect(() => isStayMockPaymentEnabled({
      ...safeTestEnv,
      DATABASE_URL: "postgresql://app@production.example.test/db",
    })).toThrow("allow-listed test database");
  });
});
