import { NextResponse } from "next/server";

export async function POST(request) {
  try {
    const { phone, amount } = await request.json();

    // 1. Format phone number (2547XXXXXXXX)
    let formattedPhone = phone.trim().replace(/[\s+-]/g, "");
    if (formattedPhone.startsWith("0")) {
      formattedPhone = `254${formattedPhone.slice(1)}`;
    } else if (formattedPhone.startsWith("7") || formattedPhone.startsWith("1")) {
      formattedPhone = `254${formattedPhone}`;
    }

    // 2. Generate OAuth token
    const consumerKey = process.env.MPESA_CONSUMER_KEY?.trim();
    const consumerSecret = process.env.MPESA_CONSUMER_SECRET?.trim();
    if (!consumerKey || !consumerSecret) {
      throw new Error("Missing Mpesa Keys in Environment variables.");
    }

    const authBase64 = Buffer.from(`${consumerKey}:${consumerSecret}`, "utf-8").toString("base64");

console.log("Decoded credentials:", Buffer.from(authBase64, "base64").toString("utf-8"));


    const tokenUrl = new URL("https://sandbox.safaricom.co.ke/oauth/v1/generate");
    tokenUrl.searchParams.append("grant_type", "client_credentials");

    const tokenResponse = await fetch(tokenUrl.toString(), {
      method: "GET",
      headers: { Authorization: `Basic ${authBase64}`, Accept: "application/json" },
      cache: "no-store",
    });

    const rawTokenText = await tokenResponse.text();
    if (!tokenResponse.ok) throw new Error(`Auth Failed: ${rawTokenText}`);
    const { access_token } = JSON.parse(rawTokenText);

    // 3. Generate timestamp (YYYYMMDDHHMMSS)
    const now = new Date();
    const timestamp =
      now.getFullYear().toString() +
      String(now.getMonth() + 1).padStart(2, "0") +
      String(now.getDate()).padStart(2, "0") +
      String(now.getHours()).padStart(2, "0") +
      String(now.getMinutes()).padStart(2, "0") +
      String(now.getSeconds()).padStart(2, "0");

    // 4. Password = base64(shortcode + passkey + timestamp)
    const shortcode = "174379"; // Sandbox shortcode
    const passkey =
      "bfb272f9628190a742137833da333f02810874b34193d25ba42f534209bb228e"; // Sandbox passkey
    const password = Buffer.from(shortcode + passkey + timestamp).toString("base64");

    // 5. Construct STK Push payload
    const stkPayload = {
      BusinessShortCode: shortcode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: "CustomerPayBillOnline",
      Amount: Math.round(amount),
      PartyA: formattedPhone,
      PartyB: shortcode,
      PhoneNumber: formattedPhone,
      CallBackURL: "https://acre-sponsor-spoof.ngrok-free.dev/api/mpesa-callback", // Ngrok tunnel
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
