// datetime-local inputs use the browser's timezone; API dates must include one.
export function localDateTimeToIso(value) {
  return value ? new Date(value).toISOString() : null;
}

export function toLocalDateTimeInput(value) {
  if (!value) return "";
  const date = new Date(value);
  const pad = (part) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
