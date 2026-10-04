import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/image', () => ({ default: ({ fill, sizes, ...props }) => <img {...props} /> }));
vi.mock('@/components/Loading', () => ({ default: () => <p>Loading</p> }));
vi.mock('@/lib/clientLogger', () => ({ default: { error: vi.fn() } }));

import RentalsPage from '@/app/(public)/rentals/page.jsx';
import RentalFlowDashboard from '@/components/RentalFlowDashboard';
import StoreOrders from '@/app/store/orders/page.jsx';

const booking = {
  id: 'order-1', status: 'BOOKING_REQUESTED', paymentPhone: '254712345678',
  user: { name: 'Buyer One' }, client: { name: 'Buyer One' },
  unit: { property: { name: 'Garden Apartment' } },
  orderItems: [{ product: { name: 'Garden Apartment', category: 'KENYAN_RENTAL_HOUSES', images: [] } }],
  bookingSlots: [{ id: 'slot-1', startDate: '2026-10-20T00:00:00.000Z', note: 'Please call on arrival.\nIs parking available?' }],
};
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('rental buyer and landlord displays', () => {
  it('renders the uploaded rental photo on the public listing', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ json: async () => ({ rentals: [{ id: 'rental-1', name: 'Garden Apartment', images: ['https://ik.imagekit.io/test/rental.jpg'] }] }) }));
    render(<RentalsPage />);
    expect((await screen.findByRole('img', { name: 'Garden Apartment' })).getAttribute('src')).toBe('https://ik.imagekit.io/test/rental.jpg');
  });

  it('shows dates, full notes and contact phone when bookings load after the dashboard mounts', () => {
    const { rerender } = render(<RentalFlowDashboard bookings={[]} currentUserRole="LANDLORD" />);
    rerender(<RentalFlowDashboard bookings={[booking]} currentUserRole="LANDLORD" />);
    expect(screen.getByText(/20 October 2026/)).toBeTruthy();
    expect(screen.getByText(/Please call on arrival/).textContent).toContain(booking.bookingSlots[0].note);
    expect(screen.getByText(/254712345678/)).toBeTruthy();
  });

  it('shows saved viewing details in the landlord order modal', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ text: async () => JSON.stringify({ orders: [booking] }) }));
    render(<StoreOrders />);
    fireEvent.click(await screen.findByText('Buyer One'));
    expect(screen.getByText(/20 October 2026/)).toBeTruthy();
    expect(screen.getByText(/Please call on arrival/).textContent).toContain(booking.bookingSlots[0].note);
  });
});
