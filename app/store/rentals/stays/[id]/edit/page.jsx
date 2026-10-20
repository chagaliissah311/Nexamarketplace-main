import StayListingForm from "@/components/StayListingForm";

export default async function EditShortStayPage({ params, searchParams }) {
  const { id } = await params;
  const query = await searchParams;
  return <StayListingForm productId={id} type={query?.type === "HOTEL" ? "HOTEL" : "SHORT_STAY"} />;
}
