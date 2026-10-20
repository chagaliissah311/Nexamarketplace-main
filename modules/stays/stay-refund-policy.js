function checkInDateParts(checkIn) {
  const date = checkIn instanceof Date ? checkIn : new Date(checkIn);
  if (Number.isNaN(date.getTime())) throw new Error("INVALID_STAY_CHECK_IN");
  return [date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate()];
}

function parseCheckInTime(checkInTime) {
  if (checkInTime == null || checkInTime === "") return [0, 0];
  if (typeof checkInTime !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(checkInTime)) {
    throw new Error("INVALID_STAY_CHECK_IN_TIME");
  }
  return checkInTime.split(":").map(Number);
}

function localPartsAt(instant, formatter) {
  const parts = formatter.formatToParts(instant);
  const values = Object.fromEntries(parts.filter(({ type }) => type !== "literal").map(({ type, value }) => [type, Number(value)]));
  return [values.year, values.month, values.day, values.hour, values.minute];
}

const comparableLocalMinute = ([year, month, day, hour, minute]) =>
  Date.UTC(year, month - 1, day, hour, minute) / 60_000;

function zonedWallTimeToUtc(year, month, day, hour, minute, timeZone) {
  const target = [year, month, day, hour, minute];
  const targetMinute = comparableLocalMinute(target);
  let candidate = targetMinute * 60_000;
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

  // Resolve the normal case with a bounded number of offset corrections.
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const observed = localPartsAt(new Date(candidate), formatter);
    const correction = (targetMinute - comparableLocalMinute(observed)) * 60_000;
    if (!correction) break;
    candidate += correction;
  }

  const resolvedParts = localPartsAt(new Date(candidate), formatter);
  if (resolvedParts.every((part, index) => part === target[index])) return new Date(candidate);

  // If a host selected a wall time skipped by a daylight-saving jump, use the
  // first valid local minute after the gap. This path is only used for such gaps.
  let firstValid = null;
  for (let offset = -180; offset <= 180; offset += 1) {
    const instant = candidate + offset * 60_000;
    const parts = localPartsAt(new Date(instant), formatter);
    if (parts[0] !== year || parts[1] !== month || parts[2] !== day) continue;
    const localMinute = comparableLocalMinute(parts);
    if (localMinute < targetMinute) continue;
    if (!firstValid || localMinute < firstValid.localMinute || (localMinute === firstValid.localMinute && instant < firstValid.instant)) {
      firstValid = { instant, localMinute };
    }
  }
  if (firstValid) return new Date(firstValid.instant);
  throw new Error("UNRESOLVABLE_STAY_LOCAL_TIME");
}

export function getStayCancellationDeadline({ checkIn, checkInTime, timeZone = "Africa/Nairobi", policy }) {
  const days = policy === "STRICT" ? 14 : policy === "MODERATE" ? 5 : policy === "FLEXIBLE" ? 0 : null;
  if (days === null) throw new Error("INVALID_CANCELLATION_POLICY");

  const [year, month, day] = checkInDateParts(checkIn);
  const cutoffDate = new Date(Date.UTC(year, month - 1, day - days));
  const [hour, minute] = parseCheckInTime(checkInTime);
  try {
    return zonedWallTimeToUtc(
      cutoffDate.getUTCFullYear(),
      cutoffDate.getUTCMonth() + 1,
      cutoffDate.getUTCDate(),
      hour,
      minute,
      timeZone,
    );
  } catch (error) {
    if (error?.message === "INVALID_STAY_CHECK_IN_TIME") throw error;
    throw new Error("INVALID_ACCOMMODATION_TIMEZONE");
  }
}

export function isStayCancellationWithinPolicy({ checkIn, checkInTime, timeZone, policy, now }) {
  const deadline = getStayCancellationDeadline({ checkIn, checkInTime, timeZone, policy });
  const instant = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(instant.getTime())) throw new Error("INVALID_CANCELLATION_TIME");
  // FLEXIBLE requires cancellation strictly before check-in; MODERATE/STRICT
  // allow cancellation exactly at the stated 5/14 local-calendar-day boundary.
  return policy === "FLEXIBLE" ? instant < deadline : instant <= deadline;
}

export function stayRefundAmountFromSnapshot(totalPriceSnapshot) {
  const text = String(totalPriceSnapshot);
  if (!/^(?:0|[1-9]\d{0,7})(?:\.\d{1,2})?$/.test(text)) throw new Error("INVALID_STAY_PRICE_SNAPSHOT");
  const [whole, fraction = ""] = text.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(cents) || cents <= 0) throw new Error("INVALID_STAY_PRICE_SNAPSHOT");
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

export function isDateWithinStay(checkIn, checkOut, date) {
  const start = Date.parse(`${checkIn instanceof Date ? checkIn.toISOString().slice(0, 10) : checkIn}T00:00:00.000Z`);
  const end = Date.parse(`${checkOut instanceof Date ? checkOut.toISOString().slice(0, 10) : checkOut}T00:00:00.000Z`);
  const value = Date.parse(`${date instanceof Date ? date.toISOString().slice(0, 10) : date}T00:00:00.000Z`);
  return Number.isFinite(start) && Number.isFinite(end) && Number.isFinite(value) && start <= value && value < end;
}
