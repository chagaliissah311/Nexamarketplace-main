import StayListingForm from "@/components/StayListingForm";

export default async function NewShortStayPage({ searchParams }) { const params = await searchParams; return <StayListingForm type={params?.type === "HOTEL" ? "HOTEL" : "SHORT_STAY"} />; }
