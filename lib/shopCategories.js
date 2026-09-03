export const SHOP_CATEGORIES = Object.freeze([
  { name: "Fashion", slug: "fashion", value: "FASHION" },
  { name: "Home & Living", slug: "home-and-living", value: "HOME_AND_LIVING" },
  { name: "Art & Design", slug: "art-and-design", value: "ART_AND_DESIGN" },
]);

export function findShopCategory(slug) {
  return SHOP_CATEGORIES.find((category) => category.slug === slug) || null;
}
