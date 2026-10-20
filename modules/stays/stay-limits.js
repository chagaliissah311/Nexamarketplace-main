export const MAX_STAY_NIGHTS = 90;
export const MAX_STAY_FUTURE_YEARS = 2;

const DAY_MS = 24 * 60 * 60 * 1000;

function parseDateOnly(value, name) {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) throw new Error(`${name} must be a valid date`);
    return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));
  }
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error(`${name} must use YYYY-MM-DD format`);
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw new Error(`${name} must be a valid calendar date`);
  }
  return date;
}

export function validateStayDateRange(checkInValue, checkOutValue, { now = new Date() } = {}) {
  const checkIn = parseDateOnly(checkInValue, "checkIn");
  const checkOut = parseDateOnly(checkOutValue, "checkOut");
  if (checkIn >= checkOut) throw new Error("checkOut must be after checkIn");

  const nights = (checkOut - checkIn) / DAY_MS;
  if (nights > MAX_STAY_NIGHTS) throw new Error(`Stay cannot exceed ${MAX_STAY_NIGHTS} nights`);

  const today = parseDateOnly(now, "today");
  const latestYear = today.getUTCFullYear() + MAX_STAY_FUTURE_YEARS;
  const month = today.getUTCMonth();
  const day = Math.min(today.getUTCDate(), new Date(Date.UTC(latestYear, month + 1, 0)).getUTCDate());
  const latestDate = new Date(Date.UTC(latestYear, month, day));
  if (checkIn > latestDate || checkOut > latestDate) {
    throw new Error(`Stay dates cannot be more than ${MAX_STAY_FUTURE_YEARS} years in the future`);
  }

  return { checkIn, checkOut, nights };
}
