import { findRentalById } from "@/modules/rentals/index.js";
import { getPublicStore } from "@/modules/stores/index.js";
import { createRentalSlot, createViewing, findActiveViewing, findOwnedProductAvailability, findProductBookingSlots, findUpcomingRentalSlots, setOwnedProductAvailability } from "./bookings.repository.js";

async function getViewableRental(userId, rentalId) {
  const rental = await findRentalById(rentalId, { select: { id: true, name: true, storeId: true, viewingFee: true, isAvailable: true, availableUnits: true, availabilityPaused: true } });
  if (!rental) throw new Error("Rental not found");
  if (!rental.isAvailable || rental.availabilityPaused || rental.availableUnits === 0) throw new Error("This rental is not available for viewing");
  const store = await getPublicStore(rental.storeId, { select: { id: true, userId: true, isActive: true, status: true } });
  if (!store || store.userId === userId) throw new Error("You cannot book your own property");
  return rental;
}

export async function requestRentalViewing(userId, { rentalId, phone, preferredDate, notes, paymentMethod = "PAYHERO" }) {
  if (paymentMethod !== "PAYHERO") throw new Error("Unsupported payment method");
  const rental = await getViewableRental(userId, rentalId);
  const startDate = preferredDate ? new Date(preferredDate) : new Date();
  if (Number.isNaN(startDate.getTime())) throw new Error("Invalid preferred date");
  const active = await findActiveViewing(userId, rentalId);
  const activeSlot = active?.bookingSlots?.[0];
  const overlaps = activeSlot && startDate <= new Date(activeSlot.endDate) && startDate >= new Date(activeSlot.startDate);
  if (active && (overlaps || !preferredDate)) throw new Error("You already have an active viewing request for this property");

  const viewingFee = Number(rental.viewingFee || 200);
  const order = await createViewing({
    order: {
      userId, storeId: rental.storeId, total: viewingFee, status: "BOOKING_REQUESTED", paymentMethod,
      paymentPhone: phone, mpesaPhone: phone,
      orderItems: { create: { productId: rental.id, quantity: 1, price: viewingFee } },
    },
    slot: {
      productId: rental.id, buyerId: userId, startDate,
      endDate: new Date(startDate.getTime() + 60 * 60 * 1000), status: "PENDING",
      note: notes || `Viewing request for ${rental.name}`,
    },
  });
  return { order, viewingFee };
}

export { findActiveViewing };
export function getOwnedAvailability(productId, storeId) { return findOwnedProductAvailability(productId, storeId); }
export function updateOwnedAvailability(productId, storeId, actorId, date, isBusy) {
  const normalizedDate = new Date(date);
  if (Number.isNaN(normalizedDate.getTime())) throw new Error("Invalid date");
  return setOwnedProductAvailability(productId, storeId, actorId, normalizedDate, Boolean(isBusy));
}
export function getProductBookingSlots(productId) { return findProductBookingSlots(productId); }

export function getUpcomingRentalBookings(productId) {
  return findUpcomingRentalSlots(productId);
}

export async function requestRentalSlot(userId, { productId, startDate, endDate, note }) {
  const start = new Date(startDate);
  const end = new Date(endDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) throw new Error("INVALID_DATE");
  if (start >= end) throw new Error("INVALID_RANGE");
  if (start < new Date()) throw new Error("PAST_START_DATE");
  const maxBookingDays = Math.max(1, Number(process.env.MAX_RENTAL_BOOKING_DAYS) || 365);
  if (end.getTime() - start.getTime() > maxBookingDays * 86_400_000) throw new Error("BOOKING_TOO_LONG");
  await getViewableRental(userId, productId);
  return createRentalSlot({ productId, buyerId: userId, startDate: start, endDate: end, note: note || null, status: "PENDING" });
}
