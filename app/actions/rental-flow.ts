'use server';

import prisma from '@/lib/prisma';
import { buildWhatsAppLink } from '@/lib/whatsapp-link';
import { sendWebPushNotification } from '@/lib/push-notifications';
import { createNotification } from '@/services/notification.service';

export async function createViewingBooking(unitId: string, clientId: string, notes?: string) {
  const unit = await prisma.unit.findUnique({
    where: { id: unitId },
    include: { property: { include: { landlord: true } } },
  });

  if (!unit || !unit.property) {
    throw new Error('Unit not found');
  }

  if (!unit.isAvailable) {
    throw new Error('This unit is no longer available');
  }

  const booking = await prisma.$transaction(async (tx) => {
    await tx.unit.update({
      where: { id: unitId },
      data: { isAvailable: false },
    });

    return tx.viewingBooking.create({
      data: {
        unitId,
        clientId,
        landlordId: unit.property.landlordId,
        notes: notes || `Viewing requested for ${unit.property.name}`,
        status: 'PENDING_VIEWING',
      },
      include: {
        unit: true,
        client: true,
        landlord: true,
      },
    });
  });

  const landlordPhone = unit.property.landlord.whatsappNumber || unit.property.landlord.phoneNumber;
  const whatsappLink = landlordPhone
    ? buildWhatsAppLink(landlordPhone, `New viewing request for ${unit.property.name}. Client ${booking.client.name} requested a viewing. Notes: ${booking.notes || 'None'}`)
    : null;

  await createNotification({
    userId: unit.property.landlordId,
    type: 'BOOKING_REQUESTED',
    title: 'New viewing booking',
    body: `${booking.client.name} requested a viewing for ${unit.property.name}.`,
    message: `${booking.client.name} requested a viewing for ${unit.property.name}.`,
    link: whatsappLink || undefined,
  });

  await sendWebPushNotification(unit.property.landlordId, {
    title: 'New viewing request',
    body: `${booking.client.name} requested a viewing for ${unit.property.name}.`,
    link: whatsappLink || undefined,
  });

  return booking;
}

export async function markReadyToMoveIn(bookingId: string) {
  const booking = await prisma.viewingBooking.update({
    where: { id: bookingId },
    data: { status: 'READY_FOR_PAYMENT' },
    include: { client: true, landlord: true, unit: { include: { property: true } } },
  });

  const tenantPhone = booking.client.whatsappNumber || booking.client.phoneNumber;
  const tenantLink = tenantPhone
    ? buildWhatsAppLink(tenantPhone, `Your viewing for ${booking.unit.property.name} is complete. Please complete payment to secure the unit.`)
    : null;

  await createNotification({
    userId: booking.clientId,
    type: 'BOOKING_APPROVED',
    title: 'Ready to move in',
    body: `Your viewing for ${booking.unit.property.name} is complete. Please complete payment to secure the unit.`,
    message: `Your viewing for ${booking.unit.property.name} is complete. Please complete payment to secure the unit.`,
    link: tenantLink || undefined,
  });

  await sendWebPushNotification(booking.clientId, {
    title: 'Ready to move in',
    body: `Your viewing for ${booking.unit.property.name} is complete. Please complete payment to secure the unit.`,
    link: tenantLink || undefined,
  });

  return booking;
}

export async function processTenantPayment(bookingId: string) {
  const result = await prisma.$transaction(async (tx) => {
    const booking = await tx.viewingBooking.findUnique({
      where: { id: bookingId },
      include: { unit: { include: { property: true } } },
    });

    if (!booking) {
      throw new Error('Booking not found');
    }

    if (booking.status !== 'READY_FOR_PAYMENT') {
      throw new Error('Booking is not ready for payment');
    }

    const property = booking.unit.property;
    if (property.availableUnits <= 0) {
      throw new Error('No units available');
    }

    await tx.viewingBooking.update({
      where: { id: bookingId },
      data: { status: 'PAID' },
    });

    await tx.property.update({
      where: { id: property.id },
      data: { availableUnits: property.availableUnits - 1 },
    });

    const updatedBooking = await tx.viewingBooking.findUnique({
      where: { id: bookingId },
      include: { client: true, landlord: true, unit: { include: { property: true } } },
    });

    return updatedBooking;
  });

  const landlordPhone = result?.landlord?.whatsappNumber || result?.landlord?.phoneNumber;
  const landlordLink = landlordPhone
    ? buildWhatsAppLink(landlordPhone, `${result?.client.name} has paid and secured ${result?.unit.property.name}.`)
    : null;

  await createNotification({
    userId: result?.landlordId,
    type: 'BOOKING_CONFIRMED',
    title: 'Payment received',
    body: `${result?.client.name} has paid and secured ${result?.unit.property.name}.`,
    message: `${result?.client.name} has paid and secured ${result?.unit.property.name}.`,
    link: landlordLink || undefined,
  });

  await sendWebPushNotification(result?.landlordId, {
    title: 'Payment received',
    body: `${result?.client.name} has paid and secured ${result?.unit.property.name}.`,
    link: landlordLink || undefined,
  });

  return result;
}

export async function createVendorOrder(vendorId: string, serviceName: string, clientId: string, notes?: string) {
  const vendor = await prisma.user.findUnique({ where: { id: vendorId } });
  if (!vendor) throw new Error('Vendor not found');

  const order = await prisma.vendorOrder.create({
    data: {
      vendorId,
      clientId,
      serviceName,
      notes: notes || `New order for ${serviceName}`,
      status: 'PENDING_ACTION',
    },
    include: {
      vendor: true,
      client: true,
    },
  });

  const vendorPhone = vendor.whatsappNumber || vendor.phoneNumber;
  const whatsappLink = vendorPhone ? buildWhatsAppLink(vendorPhone, `New order from ${order.client.name}: ${serviceName}. Notes: ${order.notes || 'None'}`) : null;

  await createNotification({
    userId: vendorId,
    type: 'ORDER_PLACED',
    title: 'New vendor order',
    body: `${order.client.name} placed a new order for ${serviceName}.`,
    message: `${order.client.name} placed a new order for ${serviceName}.`,
    link: whatsappLink || undefined,
  });

  await sendWebPushNotification(vendorId, {
    title: 'New vendor order',
    body: `${order.client.name} placed a new order for ${serviceName}.`,
    link: whatsappLink || undefined,
  });

  return order;
}
