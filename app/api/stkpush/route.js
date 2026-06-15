import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server"; 

export async function POST(request) {
  try {
    // ✅ 1. App Router Authentication
    const { userId } = await auth(); 
    if (!userId) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    
    const { amount, phone } = await request.json();

    // ✅ 2. Fetch credentials securely from environment variables
    const shortcode = process.env.MPESA_SHORTCODE?.trim();
    const passkey   = process.env.MPESA_PASSKEY?.trim();
    const callback  = process.env.MPESA_CALLBACK_URL?.trim();
    const consumerKey    = process.env.MPESA_CONSUMER_KEY?.trim();
    const consumerSecret = process.env.MPESA_CONSUMER_SECRET?.trim();

    // 🔍 Dynamic Debugger Block: Identifies exactly which key is undefined
    const missingVars = [];
    if (!shortcode) missingVars.push("MPESA_SHORTCODE");
    if (!passkey) missingVars.push("MPESA_PASSKEY");
    if (!callback) missingVars.push("MPESA_CALLBACK_URL");
    if (!consumerKey) missingVars.push("MPESA_CONSUMER_KEY");
    if (!consumerSecret) missingVars.push("MPESA_CONSUMER_SECRET");

    if (missingVars.length > 0) {
      throw new Error(`❌ Missing these specific variables: ${missingVars.join(", ")}`);
    }

    // ✅ 3. Generate OAuth token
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

    // ✅ 4. Reliable Timestamp Generator
    const now = new Date();
    const eatOffset = 3 * 60 * 60 * 1000; // EAT is UTC+3
    const eatDate = new Date(now.getTime() + eatOffset);
    
    const timestamp = eatDate.getUTCFullYear().toString() +
      (eatDate.getUTCMonth() + 1).toString().padStart(2, '0') +
      eatDate.getUTCDate().toString().padStart(2, '0') +
      eatDate.getUTCHours().toString().padStart(2, '0') +
      eatDate.getUTCMinutes().toString().padStart(2, '0') +
      eatDate.getUTCSeconds().toString().padStart(2, '0');

    // ✅ 5. Password = base64(shortcode + passkey + timestamp)
    const password = Buffer.from(shortcode + passkey + timestamp).toString("base64");

    // ✅ 6. Construct STK Push payload
    const stkPayload = {
      BusinessShortCode: shortcode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: "CustomerPayBillOnline",
      Amount: Math.round(amount), 
      PartyA: phone,              
      PartyB: shortcode,
      PhoneNumber: phone,
      CallBackURL: callback,
      AccountReference: "Nexamarketplace",
      TransactionDesc: "Cart Checkout Payment",
    };

    // ✅ 7. Trigger STK Push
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
  } catch (error) {
    console.error("❌ STK Push Error:", error);
    return NextResponse.json({ 
      success: false, 
      error: "Payment processing failed",
      debug: process.env.NODE_ENV === "development" ? error.message : undefined 
    }, { status: 500 });
  }
}
