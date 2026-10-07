import "dotenv/config";
import pg from "pg";

async function getPesapalTransactionStatus(orderTrackingId) {
  const environment = (process.env.PESAPAL_ENVIRONMENT || "sandbox").trim().toLowerCase();
  const baseUrl = environment === "production" || environment === "live"
    ? "https://pay.pesapal.com/v3"
    : "https://cybqa.pesapal.com/pesapalv3";
  const authResponse = await fetch(`${baseUrl}/api/Auth/RequestToken`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      consumer_key: process.env.PESAPAL_CONSUMER_KEY?.trim(),
      consumer_secret: process.env.PESAPAL_CONSUMER_SECRET?.trim(),
    }),
  });
  const auth = await authResponse.json();
  if (!authResponse.ok || !auth.token) throw new Error(`Pesapal auth failed (${authResponse.status})`);
  const response = await fetch(`${baseUrl}/api/Transactions/GetTransactionStatus?orderTrackingId=${encodeURIComponent(orderTrackingId)}`, {
    headers: { Authorization: `Bearer ${auth.token}`, Accept: "application/json" },
  });
  const body = await response.json();
  if (!response.ok) throw new Error(`Pesapal status failed (${response.status})`);
  return body;
}

const client = new pg.Client({
  connectionString: process.env.DATABASE_URL || process.env.DIRECT_URL,
  ssl: { rejectUnauthorized: false },
});

try {
  await client.connect();
  const result = await client.query(`
    SELECT o."id", o."isPaid", o."status", o."paymentMethod",
           o."checkoutRequestId", o."pesapalTrackingId", o."pesapalMerchantReference",
           o."paymentRedirectUrl", o."mpesaReceipt", o."mpesaCallbackProcessedAt",
           o."mpesaAmountMismatch", o."paymentExpiresAt", o."createdAt",
           (SELECT COUNT(*)::int FROM "Ticket" t WHERE t."orderId" = o."id") AS "ticketCount",
           oi."quantity", oi."ticketTierId", p."name", p."type"
    FROM "Order" o
    JOIN "OrderItem" oi ON oi."orderId" = o."id"
    JOIN "Product" p ON p."id" = oi."productId"
    WHERE p."name" ILIKE '%REDBULL%'
    ORDER BY o."createdAt" DESC
    LIMIT 10
  `);
  console.log(JSON.stringify(result.rows, null, 2));
  for (const order of result.rows) {
    if (!order.pesapalTrackingId) continue;
    const providerStatus = await getPesapalTransactionStatus(order.pesapalTrackingId);
    console.log(JSON.stringify({
      orderId: order.id,
      trackingId: order.pesapalTrackingId,
      providerStatus,
    }, null, 2));
  }
} catch (error) {
  console.error(error?.stack || error);
  process.exitCode = 1;
} finally {
  await client.end();
}
