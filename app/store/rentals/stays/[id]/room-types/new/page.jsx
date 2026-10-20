import StayRoomTypeForm from "@/components/StayRoomTypeForm";

export default async function NewRoomTypePage({ params }) {
  const { id } = await params;
  return <StayRoomTypeForm productId={id} />;
}
