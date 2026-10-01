function providerError(message, paymentRejected) {
  const error = new Error(message);
  error.paymentRejected = paymentRejected;
  return error;
}

export function normalizeKenyanMpesaPhone(phone) {
  const value = String(phone || "").replace(/[\s()-]/g, "");
  if (/^0[17]\d{8}$/.test(value)) return `254${value.slice(1)}`;
  if (/^\+254[17]\d{8}$/.test(value)) return value.slice(1);
  if (/^254[17]\d{8}$/.test(value)) return value;
  throw new Error("INVALID_MPESA_PHONE");
}

export async function initiateMpesaStkPush({ amountKes, phone, accountReference, transactionDesc, callbackUrl }) {
  const shortcode = process.env.MPESA_SHORTCODE?.trim();
  const passkey = process.env.MPESA_PASSKEY?.trim();
  const consumerKey = process.env.MPESA_CONSUMER_KEY?.trim();
  const consumerSecret = process.env.MPESA_CONSUMER_SECRET?.trim();
  if (!shortcode || !passkey || !consumerKey || !consumerSecret) {
    throw providerError("M-Pesa STK Push is not configured", true);
  }

  const environment = (process.env.MPESA_ENVIRONMENT || "sandbox").trim().toLowerCase();
  const baseUrl = ["production", "prod", "live"].includes(environment)
    ? "https://api.safaricom.co.ke"
    : "https://sandbox.safaricom.co.ke";
  const authorization = Buffer.from(`${consumerKey}:${consumerSecret}`).toString("base64");
  let tokenResponse;
  let tokenData;
  try {
    tokenResponse = await fetch(`${baseUrl}/oauth/v1/generate?grant_type=client_credentials`, {
      headers: { Authorization: `Basic ${authorization}` },
      signal: AbortSignal.timeout(10_000),
    });
    tokenData = await tokenResponse.json().catch(() => ({}));
  } catch {
    throw providerError("Unable to authenticate with M-Pesa", true);
  }
  if (!tokenResponse.ok || !tokenData.access_token) {
    throw providerError("Unable to authenticate with M-Pesa", true);
  }

  const eatDate = new Date(Date.now() + 3 * 60 * 60 * 1000);
  const timestamp = `${eatDate.getUTCFullYear()}${String(eatDate.getUTCMonth() + 1).padStart(2, "0")}${String(eatDate.getUTCDate()).padStart(2, "0")}${String(eatDate.getUTCHours()).padStart(2, "0")}${String(eatDate.getUTCMinutes()).padStart(2, "0")}${String(eatDate.getUTCSeconds()).padStart(2, "0")}`;
  const password = Buffer.from(`${shortcode}${passkey}${timestamp}`).toString("base64");
  let response;
  let result;
  try {
    response = await fetch(`${baseUrl}/mpesa/stkpush/v1/processrequest`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenData.access_token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        BusinessShortCode: shortcode,
        Password: password,
        Timestamp: timestamp,
        TransactionType: "CustomerPayBillOnline",
        Amount: amountKes,
        PartyA: phone,
        PartyB: shortcode,
        PhoneNumber: phone,
        CallBackURL: callbackUrl,
        AccountReference: accountReference,
        TransactionDesc: transactionDesc,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    result = await response.json().catch(() => ({}));
  } catch {
    throw providerError("M-Pesa initiation timed out; check payment status before retrying", false);
  }

  if (!response.ok || result.ResponseCode !== "0" || !result.CheckoutRequestID) {
    const rejected = response.ok || [400, 401, 403, 422].includes(response.status);
    throw providerError(result.ResponseDescription || "M-Pesa STK Push could not be started", rejected);
  }

  return { checkoutRequestId: result.CheckoutRequestID, merchantRequestId: result.MerchantRequestID };
}