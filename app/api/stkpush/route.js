import { NextResponse } from "next/server";
import { getAuth } from "@clerk/nextjs/server";

export async function POST(request) {
  try {
    // ✅ Verify user is authenticated
    const { userId } = await getAuth({ req: request });
    if (!userId) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    
    const { amount, phone } = await request.json();

    // ✅ Fetch credentials securely from environment variables
    const shortcode = process.env.MPESA_SHORTCODE?.trim();
    const passkey   = process.env.MPESA_PASSKEY?.trim();
    const callback  = process.env.MPESA_CALLBACK_URL?.trim();
    const consumerKey    = process.env.MPESA_CONSUMER_KEY?.trim();
    const consumerSecret = process.env.MPESA_CONSUMER_SECRET?.trim();

    if (!shortcode || !passkey || !callback || !consumerKey || !consumerSecret) {
      throw new Error("Missing required M-Pesa environment variables.");
    }

    // ✅ Generate OAuth token
    const authBase64 = Buffer.from(`${consumerKey}:${consumerSecret}`).toString("base64");
    const tokenUrl = "https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials";

    const tokenResponse = await fetch(tokenUrl, {
      method: "GET",
      headers: { Authorization: `Basic ${authBase64}` },
    });

    const tokenData = await tokenResponse.json();
    if (!tokenResponse.ok || !tokenData.access_token) {
      throw new Error(`Auth Failed: ${JSON.stringify(tokenData)}`);
    }
    const access_token = tokenData.access_token;

    // ✅ Generate timestamp in East Africa Time
    const options = {
      timeZone: "Africa/Nairobi",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    };
    const formatter = new Intl.DateTimeFormat("en-US", options);
    const parts = formatter.formatToParts(new Date());

    const getPart = (type) => {
      const p = parts.find((p) => p.type === type);
      return p ? p.value : "";
    };

    const timestamp = `${getPart("year")}${getPart("month")}${getPart("day")}${getPart("hour")}${getPart("minute")}${getPart("second")}`;

    // ✅ Password = base64(shortcode + passkey + timestamp)
    const password = Buffer.from(shortcode + passkey + timestamp).toString("base64");

    // ✅ Construct STK Push payload
    const stkPayload = {
      BusinessShortCode: shortcode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: "CustomerPayBillOnline",
      Amount: Math.round(amount), // ensure integer
      PartyA: phone,              // use client-provided phone
      PartyB: shortcode,
      PhoneNumber: phone,
      CallBackURL: callback,
      AccountReference: "Nexamarketplace",
      TransactionDesc: "Cart Checkout Payment",
    };

    // ✅ Trigger STK Push
    const stkResponse = await fetch(
      "https://sandbox.safaricom.co.ke/mpesa/stkpush/v1/processrequest",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(stkPayload),
      }
    );

    const rawStkText = await stkResponse.text();

    let data;
    try {
      data = JSON.parse(rawStkText);
    } catch {
      throw new Error("Safaricom returned non‑JSON: " + rawStkText);
    }

    if (data.ResponseCode === "0") {
      return NextResponse.json({ success: true, data });
    } else {
      return NextResponse.json(
        { success: false, error: data.ResponseDescription || "Rejected", data },
        { status: 400 }
      );
    }
  } catch {
    return NextResponse.json({ success: false, error: "Payment processing failed" }, { status: 500 });
  }
}
