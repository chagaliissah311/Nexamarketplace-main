// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/orders/[orderId]/pay/route.js";

afterEach(() => vi.unstubAllGlobals());

it("rejects existing-order payment requests without contacting a provider", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const response = await POST(new Request("https://example.test/api/orders/order-1/pay", { method: "POST" }));
  expect(response.status).toBe(503);
  await expect(response.json()).resolves.toMatchObject({ code: "PAYMENT_PROVIDER_DISABLED" });
  expect(fetch).not.toHaveBeenCalled();
});
