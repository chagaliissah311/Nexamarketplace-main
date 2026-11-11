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
  const configured = new Set([
    ...(payHeroReady ? ["PAYHERO"] : []),
  ]);
  return SUPPORTED_PAYMENT_PROVIDERS.filter((provider) => configured.has(provider));
}

export function isPaymentProviderEnabled(provider) {
  const normalized = String(provider || "").trim().toUpperCase();
  if (normalized === "MPESA") {
    return [
      process.env.MPESA_SHORTCODE,
      process.env.MPESA_PASSKEY,
      process.env.MPESA_CONSUMER_KEY,
      process.env.MPESA_CONSUMER_SECRET,
    ].every(hasConfiguredValue);
  }
  return getAvailablePaymentProviders().includes(normalized);
}
