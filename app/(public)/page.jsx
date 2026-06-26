import BestSelling from "@/components/BestSelling";
import Hero from "@/components/Hero";
import Newsletter from "@/components/Newsletter";
import OurSpecs from "@/components/OurSpec";
import EntertainmentGenres from "@/components/EntertainmentGenres";

export default async function Home() {
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000";
  const res = await fetch(`${baseUrl}/api/homepage`, {
    next: { revalidate: 60 },
  });
  const config = res.ok ? await res.json() : null;

  return (
    <div>
      <Hero config={config} />
      <EntertainmentGenres />
      <BestSelling config={config} />
      <OurSpecs />
      <Newsletter />
    </div>
  );
}
