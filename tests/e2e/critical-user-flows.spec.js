import { expect, test } from "@playwright/test";

test("homepage explains the marketplace and shows concrete trust signals", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });

  await expect(page.getByRole("heading", { name: /shop, book, learn and connect across kenya/i })).toBeVisible();
  await expect(page.getByRole("heading", { name: /everything is organized into four simple hubs/i })).toBeVisible();
  await expect(page.getByText("Verified sellers", { exact: true })).toBeVisible();
  await expect(page.getByText("Buyer protection", { exact: true })).toBeVisible();
  await expect(page.getByText("Secure payments", { exact: true })).toBeVisible();
  await expect(page.getByText("Real reviews", { exact: true })).toBeVisible();
  await expect(page.getByText("Real reviews", { exact: true }).locator("..")).toHaveAttribute("href", "/reviews");
  await expect(page.getByRole("link", { name: "Study Hub" })).toHaveAttribute("href", "/study");
  await expect(page.getByRole("link", { name: "Contributor Portal" })).toHaveAttribute("href", "/contributor/dashboard");
  await expect(page.getByRole("link", { name: "Become a contributor" })).toHaveAttribute("href", "/join-contributor");
});

test("critical private journeys reject anonymous requests", async ({ request }) => {
  const cases = [
    request.get("/api/messages"),
    request.post("/api/messages", { data: { vendorId: "vendor_1", body: "Hello" } }),
    request.post("/api/pesapal/checkout", { data: { orderIds: ["order_1"] } }),
    request.post("/api/store/create", { data: {} }),
  ];

  const responses = await Promise.all(cases);
  for (const response of responses) expect(response.status()).toBe(401);
});

test("payment callbacks reject malformed provider payloads", async ({ request }) => {
  const pesapal = await request.post("/api/pesapal/callback", { data: {} });
  expect(pesapal.status()).toBe(400);
  await expect(pesapal.json()).resolves.toMatchObject({ error: "OrderTrackingId is required" });
});
