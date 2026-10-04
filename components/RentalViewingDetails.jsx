export default function RentalViewingDetails({ booking }) {
  const slots = booking.bookingSlots || [];
  return (
    <div className="mt-3 space-y-3 text-sm text-slate-700">
      {slots.length ? slots.map((slot, index) => (
        <div key={slot.id || index}>
          <p><strong>Requested viewing date:</strong>{' '}
            {slot.startDate ? new Date(slot.startDate).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }) : 'Not provided'}
          </p>
          <p className="whitespace-pre-wrap break-words"><strong>Notes for landlord:</strong> {slot.note || booking.buyerNotes || 'No additional notes'}</p>
        </div>
      )) : (
        <>
          <p><strong>Requested viewing date:</strong> Not provided</p>
          <p className="whitespace-pre-wrap break-words"><strong>Notes for landlord:</strong> {booking.buyerNotes || booking.notes || 'No additional notes'}</p>
        </>
      )}
    </div>
  );
}
