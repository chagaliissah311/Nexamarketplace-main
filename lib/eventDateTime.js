const EVENT_TIME_ZONE = "Africa/Nairobi";
const dateTimeFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: EVENT_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function getZonedParts(date) {
  return Object.fromEntries(dateTimeFormatter.formatToParts(date).map(({ type, value }) => [type, value]));
}

export function formatEventDateTimeLocal(value) {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = getZonedParts(date);
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

export function parseEventDateTimeLocal(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value || "");
  if (!match) return new Date(Number.NaN);

  const [, yearText, monthText, dayText, hourText, minuteText] = match;
  const [year, month, day, hour, minute] = [yearText, monthText, dayText, hourText, minuteText].map(Number);
  const localAsUtc = Date.UTC(year, month - 1, day, hour, minute);
  const normalized = new Date(localAsUtc);
  if (
    normalized.getUTCFullYear() !== year ||
    normalized.getUTCMonth() !== month - 1 ||
    normalized.getUTCDate() !== day ||
    normalized.getUTCHours() !== hour ||
    normalized.getUTCMinutes() !== minute
  ) {
    return new Date(Number.NaN);
  }

  const offsetParts = getZonedParts(normalized);
  const offsetAsUtc = Date.UTC(
    Number(offsetParts.year),
    Number(offsetParts.month) - 1,
    Number(offsetParts.day),
    Number(offsetParts.hour),
    Number(offsetParts.minute),
    Number(offsetParts.second),
  );
  const date = new Date(localAsUtc - (offsetAsUtc - localAsUtc));
  if (formatEventDateTimeLocal(date) !== `${yearText}-${monthText}-${dayText}T${hourText}:${minuteText}`) {
    return new Date(Number.NaN);
  }
  return date;
}
