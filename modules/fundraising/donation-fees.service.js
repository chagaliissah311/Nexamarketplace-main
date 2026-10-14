const DEFAULT_PLATFORM_FEE_BPS = 0;

export { calculateFundraisingDonationFees } from "./donation-fees.shared.js";

function readNonnegativeInteger(name, fallback = 0, maximum = 100_000) {
  const value = Number.parseInt(process.env[name] || "", 10);
  return Number.isSafeInteger(value) && value >= 0 && value <= maximum ? value : fallback;
}

function readFeeBps(name, fallback = 0) {
  return readNonnegativeInteger(name, fallback, 10_000);
}

export function getFundraisingFeeConfig() {
  return {
    platformFeeBps: readFeeBps("FUNDRAISING_PLATFORM_FEE_BPS", DEFAULT_PLATFORM_FEE_BPS),
    mpesa: {
      providerFeeBps: readFeeBps("FUNDRAISING_MPESA_FEE_BPS"),
      providerFixedFeeCents: readNonnegativeInteger("FUNDRAISING_MPESA_FIXED_FEE_CENTS"),
    },
    pesapal: {
      providerFeeBps: readFeeBps("FUNDRAISING_PESAPAL_FEE_BPS"),
      providerFixedFeeCents: readNonnegativeInteger("FUNDRAISING_PESAPAL_FIXED_FEE_CENTS"),
    },
    payhero: {
      providerFeeBps: readFeeBps("FUNDRAISING_PAYHERO_FEE_BPS"),
      providerFixedFeeCents: readNonnegativeInteger("FUNDRAISING_PAYHERO_FIXED_FEE_CENTS"),
    },
  };
}

