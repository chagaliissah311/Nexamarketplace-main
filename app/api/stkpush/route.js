import { NextResponse } from "next/server";

export async function POST(request) {
  try {
    const { amount } = await request.json();

    // 1. Fetch credentials securely from environment variables
    const shortcode = process.env.MPESA_SHORTCODE?.trim() || "174379";
    const passkey = process.env.MPESA_PASSKEY?.trim();
    const testPhone = process.env.MPESA_TEST_PHONE_NUMBER?.trim() || "254708756864"; // Must match sandbox credential phone number
    const consumerKey = process.env.MPESA_CONSUMER_KEY?.trim();
    const consumerSecret = process.env.MPESA_CONSUMER_SECRET?.trim();

    if (!consumerKey || !consumerSecret || !passkey) {
      throw new Error("Missing Mpesa Keys in Environment variables.");
    }

    // 2. Generate OAuth token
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

    // 3. Generate Timestamp forced to East African Time (GMT+3)
    // Avoids 400 errors caused by local/UTC server time drift
    const options = { 
      timeZone: "Africa/Nairobi", 
      year: "numeric", 
      month: "2-digit", 
      day: "2-digit", 
      hour: "2-digit", 
      minute: "2-digit", 
      second: "2-digit", 
      hour12: false 
    };
    const formatter = new Intl.DateTimeFormat("en-US", options);
    const parts = formatter.formatToParts(new Date());
    
    const getPart = (type) => parts.find(p => p.type === type).value;
    const timestamp = `${getPart("year")}${getPart("month")}${getPart("day")}${getPart("hour")}${getPart("minute")}${getPart("second")}`;

    // 4. Password = base64(shortcode + passkey + timestamp)
    const password = Buffer.from(shortcode + passkey + timestamp).toString("base64");

    // 5. Construct STK Push payload
    // Note: PartyA and PhoneNumber must match the sandbox credential phone number
    const stkPayload = {
      BusinessShortCode: shortcode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: "CustomerPayBillOnline",
      Amount: Math.round(amount) || 1,
      PartyA: testPhone, 
      PartyB: shortcode,
      PhoneNumber: testPhone, 
      CallBackURL: "https://acre-sponsor-spoof.ngrok-free.dev/api/mpesa-callback",
      AccountReference: "Nexamarketplace",
      TransactionDesc: "Cart Checkout Payment",
    };

    // 6. Trigger STK Push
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
    console.log("STK Response:", rawStkText);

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
  } catch (error) {
    console.error("--- MPESA API CRASH ---", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}