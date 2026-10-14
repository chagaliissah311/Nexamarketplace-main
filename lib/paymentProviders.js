export const ENABLED_PAYMENT_PROVIDERS = Object.freeze(["PESAPAL", "PAYHERO"]);
export const PAYMENT_PROVIDER_LABELS = Object.freeze({
  PESAPAL: "Pesapal",
  MPESA: "M-Pesa STK",
  PAYHERO: "PayHero STK",
});

export function isPaymentProviderEnabled(provider) {
  return ENABLED_PAYMENT_PROVIDERS.includes(String(provider || "").trim().toUpperCase());
}
