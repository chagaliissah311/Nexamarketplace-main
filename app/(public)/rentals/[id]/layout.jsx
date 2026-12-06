import { getProductWithDetails } from "@/lib/queries";
import { createShareMetadata } from "@/lib/shareMetadata";

export async function generateMetadata({ params }) {
  const { id } = await params;
  const rental = await getProductWithDetails(id);
  const path = `/rentals/${encodeURIComponent(id)}`;

  if (!rental) {
    return createShareMetadata({
      title: "Rental not found | NexaAfriqa",
      description: "This rental listing is unavailable.",
      path,
    });
  }

  return createShareMetadata({
    title: `${rental.name} | NexaAfriqa Rentals`,
    description: rental.description || `View rental details and booking information for ${rental.name}.`,
    path,
    image: Array.isArray(rental.images) ? rental.images[0] : undefined,
  });
}

export default function RentalLayout({ children }) {
  return children;
}
