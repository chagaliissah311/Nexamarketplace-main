import { SUPPORTED_PAYMENT_PROVIDERS } from "@/lib/paymentProviders";

function hasConfiguredValue(value) {
  const normalized = String(value || "").trim();
  return Boolean(normalized && !/^(your[_-]|change.?me|replace[_-]|example|__)/i.test(normalized));
}

export function getAvailablePaymentProviders(env = process.env) {
  const payHeroAuth = [
    env.PAYHERO_BASIC_AUTH_TOKEN,
    env.BASIC_AUTH_TOKEN,
  ].some(hasConfiguredValue) || (
    [env.PAYHERO_API_USERNAME, env.API_USERNAME].some(hasConfiguredValue) &&
    [env.PAYHERO_API_PASSWORD, env.API_PASSWORD].some(hasConfiguredValue)
  );
  const payHeroChannel = env.PAYHERO_CHANNEL_ID?.trim() || env.PAYMENT_CHANNEL_ID?.trim() || "";
  const payHeroReady = Boolean(payHeroAuth && /^\d+$/.test(payHeroChannel));
  const nexaPayReady = hasConfiguredValue(env.NEXA_PAY_SECRET_KEY) && hasConfiguredValue(env.NEXA_PAY_WEBHOOK_SECRET);
  const configured = new Set([
    ...(payHeroReady ? ["PAYHERO"] : []),
    ...(nexaPayReady ? ["NEXAPAY"] : []),
  ]);
  return SUPPORTED_PAYMENT_PROVIDERS.filter((provider) => configured.has(provider));
}

export function isPaymentProviderEnabled(provider) {
  const normalized = String(provider || "").trim().toUpperCase();
  const canonical = normalized === "MPESA" ? "NEXAPAY" : normalized;
  return getAvailablePaymentProviders().includes(canonical);
}
