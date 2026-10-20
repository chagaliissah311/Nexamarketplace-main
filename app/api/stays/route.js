import { NextResponse } from "next/server";
import { getCachedStaySearch, listStayProducts } from "@/modules/stays";
import { validateStayDateRange } from "@/modules/stays/stay-limits.js";
import { checkRateLimit } from "@/lib/redisRateLimiter";

export const dynamic = "force-dynamic";

const DEFAULT_PAGE_SIZE = 24;
const MAX_PAGE_SIZE = 24;
const MAX_PAGE = 1000;

function boundedInteger(value, fallback, min, max) {
  if (value == null || !/^\d+$/.test(value)) return fallback;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? Math.max(min, Math.min(max, parsed)) : max;
}

export async function GET(request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "global";
  const limit = await checkRateLimit(`stays-search:${ip}`, 90, 60_000);
  if (!limit.allowed) return NextResponse.json({ error: "Too many search requests" }, { status: 429 });
  const params = new URL(request.url).searchParams;
  const location = params.get("location")?.trim();
  const checkIn = params.get("checkIn");
  const checkOut = params.get("checkOut");
  const guests = Math.max(1, Math.min(20, Number.parseInt(params.get("guests") || "1", 10) || 1));
  const page = boundedInteger(params.get("page"), 1, 1, MAX_PAGE);
  const pageSize = boundedInteger(params.get("pageSize"), DEFAULT_PAGE_SIZE, 1, MAX_PAGE_SIZE);
  const minPriceRaw = params.get("minPrice");
  const maxPriceRaw = params.get("maxPrice");
  const parsePrice = (value) => value == null || value === "" ? null : (/^\d{1,8}(?:\.\d{1,2})?$/.test(value) ? Number(value) : NaN);
  const minPrice = parsePrice(minPriceRaw);
  const maxPrice = parsePrice(maxPriceRaw);
  if ((minPrice != null && (!Number.isFinite(minPrice) || minPrice < 0)) || (maxPrice != null && (!Number.isFinite(maxPrice) || maxPrice < 0)) || (minPrice != null && maxPrice != null && minPrice > maxPrice)) {
    return NextResponse.json({ error: "Enter a valid nightly price range" }, { status: 400 });
  }
  const rawAmenities = params.getAll("amenities").flatMap((item) => item.split(",")).map((item) => item.trim()).filter(Boolean);
  const allowedAmenities = new Set(["Wi-Fi", "Kitchen", "Washer", "Parking", "Pool", "Air conditioning", "Heating", "Workspace", "TV", "Breakfast", "Pets allowed", "Hot water"]);
  const amenities = [...new Set(rawAmenities)];
  if (amenities.length > 12 || amenities.some((item) => !allowedAmenities.has(item))) {
    return NextResponse.json({ error: "Select valid amenities" }, { status: 400 });
  }
  if ((checkIn && !/^\d{4}-\d{2}-\d{2}$/.test(checkIn)) || (checkOut && !/^\d{4}-\d{2}-\d{2}$/.test(checkOut)) || Boolean(checkIn) !== Boolean(checkOut)) {
    return NextResponse.json({ error: "Provide both check-in and check-out dates in YYYY-MM-DD format" }, { status: 400 });
  }
  const validDate = (value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  };
  if (checkIn && (!validDate(checkIn) || !validDate(checkOut) || checkIn >= checkOut)) {
    return NextResponse.json({ error: "Check-out must be after check-in" }, { status: 400 });
  }
  if (checkIn) {
    try {
      validateStayDateRange(checkIn, checkOut);
    } catch (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
  }
  try {
    const search = { location, checkIn, checkOut, guests, type: params.get("type"), minPrice, maxPrice, amenities, page, pageSize };
    const rows = await getCachedStaySearch(search, () => listStayProducts({
      ...search,
      take: pageSize,
      skip: (page - 1) * pageSize,
    }));
    const stays = rows.map((product) => ({ ...product, unit: product.accommodation.units[0] }));
    return NextResponse.json({ stays, page, pageSize });
  } catch {
    return NextResponse.json({ error: "Could not load stays" }, { status: 500 });
  }
}
