function providerName() {
  return (process.env.SMS_PROVIDER || "africas-talking").trim().toLowerCase();
}

function providerConfigured(name) {
  if (name === "africas-talking") return Boolean(process.env.AT_USERNAME?.trim() && process.env.AT_API_KEY?.trim());
  if (name === "twilio") return Boolean(process.env.TWILIO_ACCOUNT_SID?.trim() && process.env.TWILIO_AUTH_TOKEN?.trim() && process.env.TWILIO_FROM?.trim());
  return false;
}

function extractDebugCode(message) {
  const match = String(message || "").match(/\b(\d{6})\b/);
  return match ? match[1] : "123456";
}

async function sendWithAfricasTalking({ to, message }) {
  const username = process.env.AT_USERNAME?.trim();
  const apiKey = process.env.AT_API_KEY?.trim();
  if (!username || !apiKey) throw new Error("SMS_PROVIDER_NOT_CONFIGURED");
  const response = await fetch("https://api.africastalking.com/version1/messaging", {
    method: "POST",
    headers: { apiKey, Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ username, to: to.startsWith("+") ? to : `+${to}`, message }),
    signal: AbortSignal.timeout(10_000),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.SMSMessageData?.Recipients?.[0]?.statusCode !== 101) throw new Error("SMS_DELIVERY_FAILED");
  return { sent: true, provider: "africas-talking" };
}

async function sendWithTwilio({ to, message }) {
  const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const from = process.env.TWILIO_FROM?.trim();
  if (!accountSid || !authToken || !from) throw new Error("SMS_PROVIDER_NOT_CONFIGURED");
  const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`, {
    method: "POST",
    headers: { Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ To: to.startsWith("+") ? to : `+${to}`, From: from, Body: message }),
    signal: AbortSignal.timeout(10_000),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.sid) throw new Error("SMS_DELIVERY_FAILED");
  return { sent: true, provider: "twilio", id: body.sid };
}

export async function sendSmsMessage(input) {
  if (process.env.NODE_ENV === "test") return { sent: true, provider: "stub" };
  if (!input?.to || !input?.message) throw new Error("INVALID_SMS_MESSAGE");

  const provider = providerName();
  if (provider === "onscreen") {
    return { sent: true, provider: "onscreen", debugCode: extractDebugCode(input.message) };
  }
  if (process.env.NODE_ENV !== "production" && !providerConfigured(provider)) {
    const debugCode = extractDebugCode(input.message);
    return { sent: true, provider: "dev-stub", debugCode };
  }

  switch (provider) {
    case "africas-talking": return sendWithAfricasTalking(input);
    case "twilio": return sendWithTwilio(input);
    default: throw new Error("SMS_PROVIDER_UNSUPPORTED");
  }
}