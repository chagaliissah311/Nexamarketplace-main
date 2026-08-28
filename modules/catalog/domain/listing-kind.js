export const LISTING_KIND = Object.freeze({
  PRODUCT: "PRODUCT",
  EVENT: "EVENT",
  CUSTOM_SERVICE: "CUSTOM_SERVICE",
  RENTAL: "RENTAL",
});

export function classifyListing(listing) {
  if (listing?.category === "KENYAN_RENTAL_HOUSES") return LISTING_KIND.RENTAL;
  if (listing?.isCustomService === true) return LISTING_KIND.CUSTOM_SERVICE;
  if (listing?.type === "LIVE_STREAM_EVENT" || listing?.type === "IN_PERSON_SESSION") {
    return LISTING_KIND.EVENT;
  }
  return LISTING_KIND.PRODUCT;
}

export function isMarketplaceListing(listing) {
  return classifyListing(listing) !== LISTING_KIND.RENTAL;
}

export function validateListingKind(listing, store) {
  const kind = classifyListing(listing);
  if (kind === LISTING_KIND.RENTAL && store?.storeType !== "RENTALS") {
    throw new Error("General stores cannot publish rental properties");
  }
  if (kind !== LISTING_KIND.RENTAL && store?.storeType === "RENTALS") {
    throw new Error("Rental stores can only publish rental properties");
  }
  if (kind === LISTING_KIND.CUSTOM_SERVICE && listing.type !== "IN_PERSON_SESSION") {
    throw new Error("Custom bookable services must be in-person sessions");
  }
  return kind;
}
