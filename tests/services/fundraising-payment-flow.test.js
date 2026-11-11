// @vitest-environment node
// Exercise the real services and repositories with a stateful Prisma double.
// Unique constraints and atomic conditional writes are modeled here; this is
// not a substitute for running migrations and concurrency tests on PostgreSQL.
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ donation: {}, campaign: {}, auditLog: {} }));
const provider = vi.hoisted(() => ({ push: vi.fn(), query: vi.fn(), submit: vi.fn(), status: vi.fn() }));
const nexaPay = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ default: db }));
vi.mock("@/lib/mpesaStkPush", () => ({ initiateMpesaStkPush: provider.push, normalizeKenyanMpesaPhone: () => "254712345678" }));
vi.mock("@/lib/nexaPay", () => ({ initiateNexaPayStkPush: nexaPay.push }));
vi.mock("@/lib/mpesaStkQuery", () => ({ verifyStkPayment: provider.query }));
vi.mock("@/lib/pesapal", () => ({
  submitPesapalOrder: provider.submit, getPesapalTransactionStatus: provider.status,
  getPesapalConfig: () => ({ ipnId: "ipn" }), normalizePesapalBillingAddress: () => ({ email_address: "donor@example.test" }),
}));
vi.mock("@/modules/fundraising/donation-events.service.js", () => ({ queueFundraisingDonationReceipt: vi.fn().mockResolvedValue({ ids: ["receipt-event-1"] }) }));
import { startMpesaDonation, startPesapalDonation, transitionDonationStatus, settleMpesaFundraisingDonation, settlePesapalFundraisingDonation, reconcileStaleMpesaDonation, getCampaignDonationTotal } from "@/modules/fundraising";

let rows;
const copy = (row) => row ? { ...row } : null;
function matches(row, where) {
  return Object.entries(where).every(([key, value]) => {
    if (key === "OR") return value.some((filter) => matches(row, filter));
    if (key === "paymentProvider_providerReference") return matches(row, value);
    return row[key] === value;
  });
}
const request = { donorId: "donor", campaignId: "campaign", amountCents: 15000, phone: "0712345678", donorEmail: "donor@example.test", idempotencyKey: "payment-attempt-0001" };
const origin = "https://example.test";
const starts = { mpesa: startMpesaDonation, pesapal: startPesapalDonation };

function seed(paymentProvider = "mpesa", overrides = {}) {
  const id = `donation-${rows.size + 1}`;
  const row = { ...request, id, amountCents: 15000n, currency: "KES", paymentProvider, status: "pending", providerReference: `track-${id}`, providerMerchantReference: `merchant-${id}`, ...overrides };
  rows.set(id, row);
  return row;
}
function callback(row, success = true, amount = 150) {
  if (row.paymentProvider === "mpesa") {
    provider.query.mockResolvedValue({ verified: success, result: { CheckoutRequestID: row.providerReference, ResultCode: success ? "0" : "1032" } });
    return settleMpesaFundraisingDonation({ checkoutRequestId: row.providerReference, resultCode: success ? "0" : "1032", amountKes: amount, receipt: `receipt-${row.id}` });
  }
  provider.status.mockResolvedValue({ status_code: success ? 1 : 2, order_tracking_id: row.providerReference, merchant_reference: row.providerMerchantReference, amount, confirmation_code: `receipt-${row.id}` });
  return settlePesapalFundraisingDonation({ trackingId: row.providerReference, merchantReference: row.providerMerchantReference });
}

beforeEach(() => {
  vi.resetAllMocks();
  rows = new Map();
  db.$transaction = vi.fn(async (work) => work(db));
  db.$queryRaw = vi.fn(async () => [{ id: "donor" }]);
  db.donation.count = vi.fn(async () => rows.size);
  db.campaign.findUnique = vi.fn(async () => ({ id: "campaign", status: "active" }));
  db.auditLog.create = vi.fn(async ({ data }) => data);
  db.donation.findUnique = vi.fn(async ({ where }) => copy([...rows.values()].find((row) => matches(row, where))));
  db.donation.findFirst = db.donation.findUnique;
  db.donation.create = vi.fn(async ({ data }) => {
    if ([...rows.values()].some((row) => row.idempotencyKey === data.idempotencyKey)) throw Object.assign(new Error("unique"), { code: "P2002" });
    return copy(seed(data.paymentProvider, { providerReference: null, providerMerchantReference: null, ...data }));
  });
  db.donation.updateMany = vi.fn(async ({ where, data }) => {
    const row = [...rows.values()].find((entry) => matches(entry, where));
    if (!row) return { count: 0 };
    Object.assign(row, data);
    return { count: 1 };
  });
  db.donation.aggregate = vi.fn(async ({ where }) => ({ _sum: { amountCents: [...rows.values()].filter((row) => matches(row, where)).reduce((sum, row) => sum + row.amountCents, 0n) } }));
  nexaPay.push.mockResolvedValue({ checkoutRequestId: "checkout" });
  provider.submit.mockResolvedValue({ order_tracking_id: "checkout", redirect_url: "https://pay.example.test" });
});

describe.each(["mpesa", "pesapal"])("%s payment flow", (paymentProvider) => {
  it("double-tap creates one donation and sends one payment request", async () => {
    const results = await Promise.all([starts[paymentProvider](request, origin), starts[paymentProvider](request, origin)]);
    expect(rows.size).toBe(1);
    expect(results.map((result) => result.reused).sort()).toEqual([false, true]);
    expect(paymentProvider === "mpesa" ? nexaPay.push : provider.submit).toHaveBeenCalledTimes(1);
  });

  it("reuses the donation if another tap claims pending before the status read", async () => {
    const row = seed(paymentProvider, { status: "initiated" });
    const original = db.donation.findUnique.getMockImplementation();
    db.donation.findUnique.mockImplementation(async (args) => {
      if (args.select?.status) row.status = "pending";
      return original(args);
    });
    await expect(starts[paymentProvider](request, origin)).resolves.toMatchObject({ reused: true });
    expect(paymentProvider === "mpesa" ? nexaPay.push : provider.submit).not.toHaveBeenCalled();
  });

  it("leaves an ambiguous initiation timeout pending and does not charge again on retry", async () => {
    const send = paymentProvider === "mpesa" ? nexaPay.push : provider.submit;
    send.mockRejectedValueOnce(new Error("timeout"));
    await expect(starts[paymentProvider](request, origin)).rejects.toThrow("timeout");
    await expect(starts[paymentProvider](request, origin)).resolves.toMatchObject({ reused: true, donation: { status: "pending" } });
    expect(send).toHaveBeenCalledTimes(1);
    expect(await getCampaignDonationTotal("campaign")).toBe(0n);
  });

  it("rejects reuse of an idempotency key with a changed amount", async () => {
    seed(paymentProvider);
    await expect(starts[paymentProvider]({ ...request, amountCents: 16000 }, origin)).rejects.toThrow("IDEMPOTENCY_KEY_REUSED");
  });

  it("settles concurrent duplicate callbacks once and counts one contribution", async () => {
    const row = seed(paymentProvider);
    const results = await Promise.all(Array.from({ length: 12 }, () => callback(row)));
    expect(results.every((result) => result.settled)).toBe(true);
    expect(row.status).toBe("confirmed");
    expect(await getCampaignDonationTotal("campaign")).toBe(15000n);
    expect(db.auditLog.create.mock.calls.filter(([{ data }]) => data.action === "DONATION_PAYMENT_CONFIRMED")).toHaveLength(1);
  });

  it.each([[true, false, "confirmed", 15000n], [false, true, "failed", 0n]])("ignores reordered terminal events (%s then %s)", async (first, second, status, total) => {
    const row = seed(paymentProvider);
    await callback(row, first);
    expect(await callback(row, second)).toMatchObject({ reason: "OUT_OF_ORDER" });
    expect(row.status).toBe(status);
    expect(await getCampaignDonationTotal("campaign")).toBe(total);
  });

  it.each([149, 151, 0, 149.999, 150.001])("rejects the wrong amount %s without changing the total", async (amount) => {
    const row = seed(paymentProvider);
    expect(await callback(row, true, amount)).toMatchObject({ reason: "DONATION_CALLBACK_AMOUNT_MISMATCH" });
    expect(row.status).toBe("pending");
    expect(await getCampaignDonationTotal("campaign")).toBe(0n);
  });

  it("survives a verification timeout and accepts a later callback", async () => {
    const row = seed(paymentProvider);
    (paymentProvider === "mpesa" ? provider.query : provider.status).mockRejectedValueOnce(new Error("timeout"));
    await expect(callback(row)).rejects.toThrow("timeout");
    expect(row.status).toBe("pending");
    expect(await callback(row)).toMatchObject({ settled: true });
    expect(await getCampaignDonationTotal("campaign")).toBe(15000n);
  });
});

it("counts concurrent distinct donations once, isolates campaigns, and removes refunds", async () => {
  const donations = Array.from({ length: 30 }, (_, index) => seed("mpesa", { amountCents: BigInt((index + 1) * 1000), idempotencyKey: `key-${index}` }));
  seed("mpesa", { campaignId: "other", status: "confirmed", amountCents: 999999n });
  provider.query.mockImplementation(async (id) => ({ verified: true, result: { CheckoutRequestID: id, ResultCode: "0" } }));
  const settle = (row) => settleMpesaFundraisingDonation({ checkoutRequestId: row.providerReference, resultCode: "0", amountKes: Number(row.amountCents) / 100, receipt: `receipt-${row.id}` });
  await Promise.all(donations.flatMap((row) => [settle(row), settle(row)]));
  expect(await getCampaignDonationTotal("campaign")).toBe(465000n);
  await transitionDonationStatus({ donationId: donations[0].id, nextStatus: "refunded" });
  expect(await settle(donations[0])).toMatchObject({ reason: "OUT_OF_ORDER" });
  expect(await getCampaignDonationTotal("campaign")).toBe(464000n);
  expect(await getCampaignDonationTotal("empty")).toBe(0n);
});

it("races scheduled reconciliation against a callback without double counting", async () => {
  const row = seed();
  const results = await Promise.all([callback(row), reconcileStaleMpesaDonation(row.id)]);
  expect(results[0].settled).toBe(true);
  expect(row.status).toBe("confirmed");
  expect(await getCampaignDonationTotal("campaign")).toBe(15000n);
});

it("accepts a verified Pesapal callback before the checkout response is saved", async () => {
  provider.submit.mockImplementation(async ({ id }) => {
    provider.status.mockResolvedValue({ status_code: 1, order_tracking_id: "early-track", merchant_reference: id, amount: 150 });
    expect(await settlePesapalFundraisingDonation({ trackingId: "early-track", merchantReference: id })).toMatchObject({ settled: true });
    return { order_tracking_id: "early-track", redirect_url: "https://pay.example.test" };
  });
  await expect(startPesapalDonation(request, origin)).resolves.toMatchObject({ donation: { status: "confirmed", providerReference: "early-track" } });
  expect(await getCampaignDonationTotal("campaign")).toBe(15000n);
});

it("requires a verified merchant reference before accepting an unbound tracking ID", async () => {
  const row = seed("pesapal", { providerReference: null });
  provider.status.mockResolvedValue({ status_code: 1, order_tracking_id: "unrelated-payment", amount: 150 });
  expect(await settlePesapalFundraisingDonation({ trackingId: "unrelated-payment", merchantReference: row.providerMerchantReference })).toMatchObject({ reason: "DONATION_CALLBACK_MERCHANT_REFERENCE_MISMATCH" });
  expect(row.status).toBe("pending");
});

it("audits a stale pending Pesapal event after confirmation without regressing status", async () => {
  const row = seed("pesapal");
  await callback(row);
  provider.status.mockResolvedValue({ status_code: 0, order_tracking_id: row.providerReference, merchant_reference: row.providerMerchantReference });
  expect(await settlePesapalFundraisingDonation({ trackingId: row.providerReference })).toMatchObject({ reason: "OUT_OF_ORDER" });
  expect(row.status).toBe("confirmed");
  expect(await getCampaignDonationTotal("campaign")).toBe(15000n);
});
