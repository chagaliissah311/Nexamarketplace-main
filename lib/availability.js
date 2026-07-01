function toDayKey(date) {
  const value = new Date(date);
  return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, "0")}-${String(value.getUTCDate()).padStart(2, "0")}`;
}

function addDays(date, amount) {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + amount);
  return next;
}

function isBusyMarker(slot) {
  return slot?.note === "availability:busy";
}

export function buildAvailabilityCalendar({ availabilityBlocks = [], bookingSlots = [], startDate = new Date(), days = 30 }) {
  const entries = [];
  const baseDate = new Date(startDate);
  baseDate.setUTCHours(0, 0, 0, 0);

  for (let index = 0; index < days; index += 1) {
    const currentDate = addDays(baseDate, index);
    const key = toDayKey(currentDate);

    const block = availabilityBlocks.find((item) => toDayKey(item.date) === key);
    const busyMarker = block?.isBusy || bookingSlots.find((slot) => {
      if (!isBusyMarker(slot)) return false;
      const slotStart = new Date(slot.startDate);
      const slotEnd = new Date(slot.endDate);
      return currentDate >= slotStart && currentDate < slotEnd;
    });
    const booking = bookingSlots.find((slot) => {
      if (isBusyMarker(slot)) return false;
      const slotStart = new Date(slot.startDate);
      const slotEnd = new Date(slot.endDate);
      return currentDate >= slotStart && currentDate < slotEnd;
    });

    let status = "AVAILABLE";
    let note = "Open for booking";

    if (busyMarker) {
      status = "BUSY";
      note = block?.note || busyMarker.note || "Vendor marked this date as busy";
    } else if (booking) {
      status = "BOOKED";
      note = "Already reserved";
    }

    entries.push({
      date: currentDate.toISOString(),
      label: currentDate.toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" }),
      status,
      note,
      isAvailable: status === "AVAILABLE",
      isBusy: status === "BUSY",
      isBooked: status === "BOOKED",
    });
  }

  return entries;
}
