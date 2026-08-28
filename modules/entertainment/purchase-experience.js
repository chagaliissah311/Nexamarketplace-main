// Entertainment entitlement policy. Import through modules/entertainment/index.js.
export function resolvePurchaseExperience(product) {
  const type = product?.type || "DIGITAL_DOWNLOAD";
  const isEvent = type === "LIVE_STREAM_EVENT" || type === "IN_PERSON_SESSION";
  const isDigital = type === "DIGITAL_DOWNLOAD" || type === "LIVE_STREAM_EVENT";
  const isSubscription = type === "SUBSCRIPTION";

  return {
    isEvent,
    isDigital,
    isSubscription,
    actionLabel: isSubscription
      ? "Subscription access"
      : isEvent
        ? "Event access"
        : isDigital
          ? "Digital access"
          : "Purchase access",
    entitlementType: isSubscription
      ? "SUBSCRIPTION"
      : isEvent
        ? "EVENT"
        : "DIGITAL",
    defaultAccessLimit: isSubscription ? 1 : 1,
  };
}

export function buildAccessMetadata(product, quantity = 1) {
  const experience = resolvePurchaseExperience(product);
  const expiresAt = product?.eventDate ? new Date(product.eventDate) : null;

  return {
    entitlementType: experience.entitlementType,
    accessLimit: experience.isSubscription ? 1 : quantity,
    expiresAt,
    notes: experience.isEvent
      ? "Access is unlocked for the event ticket and attendee check-in workflow."
      : experience.isSubscription
        ? "Subscription access starts immediately and renews according to the plan settings."
        : "Digital content access is available in your purchases dashboard.",
  };
}
