'use client';

import { useEffect, useState } from 'react';
import RentalViewingDetails from '@/components/RentalViewingDetails';
import { buildWhatsAppLink } from '@/lib/whatsapp-link';

const EMPTY_BOOKINGS: Array<any> = [];

export default function RentalFlowDashboard({
  bookings = EMPTY_BOOKINGS,
  currentUserRole = 'CLIENT',
  userPhone,
}: {
  bookings?: Array<any>;
  currentUserRole?: string;
  userPhone?: string | null;
}) {
  const [localBookings, setLocalBookings] = useState(bookings);
  useEffect(() => { setLocalBookings(bookings); }, [bookings]);

  const updateBooking = (bookingId: string, nextStatus: string) => {
    setLocalBookings((current) =>
      current.map((booking) =>
        booking.id === bookingId ? { ...booking, status: nextStatus } : booking
      )
    );
  };

  const updateOrderStatus = async (orderId: string, status: string) => {
    const response = await fetch('/api/store/orders', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId, status }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Unable to update booking');
    updateBooking(orderId, result.order.status);
  };

  return (
    <div className="space-y-6">
      {localBookings.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 text-sm text-slate-500">
          No bookings yet.
        </div>
      ) : (
        <div className="space-y-4">
          {localBookings.map((booking) => {
            const phone = booking.paymentPhone || booking.mpesaPhone || booking.client?.whatsappNumber || booking.client?.phoneNumber || userPhone;
            const whatsappLink = phone ? buildWhatsAppLink(phone, `Hi ${booking.client?.name || 'there'}, I am contacting you about your rental booking for ${booking.unit?.property?.name || 'the property'}.`) : null;

            return (
              <div key={booking.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <div>
                    <p className="text-sm font-semibold text-slate-800">
                      {booking.unit?.property?.name || 'Property'}
                    </p>
                    <p className="text-xs text-slate-500">
                      Client: {booking.client?.name || 'Unknown'} · Status: {booking.status}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {currentUserRole === 'LANDLORD' && booking.status === 'BOOKING_REQUESTED' && (
                      <button
                        type="button"
                        onClick={() => updateOrderStatus(booking.id, 'VIEWING_SCHEDULED')}
                        className="rounded-md bg-green-600 px-3 py-2 text-xs font-semibold text-white hover:bg-green-700"
                      >
                        Schedule Viewing
                      </button>
                    )}

                    {currentUserRole === 'LANDLORD' && booking.status === 'VIEWING_SCHEDULED' && (
                      <button
                        type="button"
                        onClick={() => updateOrderStatus(booking.id, 'VIEWING_COMPLETED')}
                        className="rounded-md bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                      >
                        Mark Viewing Done
                      </button>
                    )}

                    {whatsappLink && (
                      <a
                        href={whatsappLink}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-md border border-green-300 bg-green-50 px-3 py-2 text-xs font-semibold text-green-700 hover:bg-green-100"
                      >
                        WhatsApp
                      </a>
                    )}

                    {currentUserRole === 'LANDLORD' && ['BOOKING_REQUESTED', 'VIEWING_SCHEDULED'].includes(booking.status) && (
                      <button
                        type="button"
                        onClick={() => updateOrderStatus(booking.id, 'CANCELLED')}
                        className="rounded-md border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
                      >
                        Decline
                      </button>
                    )}
                  </div>
                </div>
                {phone && <p className="mt-2 text-sm text-slate-700"><strong>Contact phone:</strong> {phone}</p>}
                <RentalViewingDetails booking={booking} />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
