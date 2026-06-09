async function getHomepageConfig() {
  const res = await fetch(`${process.env.NEXT_PUBLIC_BASE_URL || ''}/api/homepage`, {
    next: { revalidate: 60 }
  })
  if (!res.ok) return null
  return res.json()
}

import BestSelling from "@/components/BestSelling";
import Hero from "@/components/Hero";
import Newsletter from "@/components/Newsletter";
import OurSpecs from "@/components/OurSpec";
import EntertainmentGenres from "@/components/EntertainmentGenres";

export default async function Home() {
  const config = await getHomepageConfig()
  return (
    <div>
      <Hero config={config} />
      <EntertainmentGenres />
      <BestSelling />
      <OurSpecs />
      <Newsletter />
    </div>
  );
}
