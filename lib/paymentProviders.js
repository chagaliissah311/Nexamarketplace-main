export const ENABLED_PAYMENT_PROVIDERS = Object.freeze([]);
export const PAYMENT_PROVIDER_LABELS = Object.freeze({
  MPESA: "M-Pesa STK",
  PAYHERO: "PayHero STK",
});

export function isPaymentProviderEnabled(provider) {
  return ENABLED_PAYMENT_PROVIDERS.includes(String(provider || "").trim().toUpperCase());
}
export const PAYMENTS_UNAVAILABLE_MESSAGE = "Online payments are currently unavailable. Please do not send money. Check back later.";

export function assertPaymentProviderEnabled(provider) {
  if (!isPaymentProviderEnabled(provider)) {
    throw Object.assign(new Error(PAYMENTS_UNAVAILABLE_MESSAGE), { code: "PAYMENT_PROVIDER_DISABLED" });
  }
}
