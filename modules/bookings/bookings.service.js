import { findRentalById } from "@/modules/rentals/index.js";
import { getPublicStore } from "@/modules/stores/index.js";
import { createViewing, findActiveViewing, findOwnedProductAvailability, findProductBookingSlots, setOwnedProductAvailability } from "./bookings.repository.js";

export async function requestRentalViewing(userId, { rentalId, phone, preferredDate, notes, paymentMethod = "PESAPAL" }) {
  if (paymentMethod !== "PESAPAL") throw new Error("Unsupported payment method");
  const rental = await findRentalById(rentalId, { select: { id: true, name: true, storeId: true, viewingFee: true, isAvailable: true } });
  if (!rental) throw new Error("Rental not found");
  if (!rental.isAvailable) throw new Error("This rental is not available for viewing");
  const store = await getPublicStore(rental.storeId, { select: { id: true, userId: true, isActive: true, status: true } });
  if (!store || store.userId === userId) throw new Error("You cannot book your own property");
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
export function getOwnedAvailability(productId, userId) { return findOwnedProductAvailability(productId, userId); }
export function updateOwnedAvailability(productId, userId, date, isBusy) {
  const normalizedDate = new Date(date);
  if (Number.isNaN(normalizedDate.getTime())) throw new Error("Invalid date");
  return setOwnedProductAvailability(productId, userId, normalizedDate, Boolean(isBusy));
}
export function getProductBookingSlots(productId) { return findProductBookingSlots(productId); }
