import dynamic from 'next/dynamic';
import BestSelling from "@/components/BestSelling";
import Hero from "@/components/Hero";
import { getHomepageConfig } from "@/services/homepageConfig";

const EntertainmentGenres = dynamic(() => import('@/components/EntertainmentGenres'), {
  loading: () => <div className="h-40" />,
  ssr: true,
});

const OurSpecs = dynamic(() => import('@/components/OurSpec'), {
  loading: () => <div className="h-40" />,
  ssr: true,
});

const Newsletter = dynamic(() => import('@/components/Newsletter'), {
  loading: () => <div className="h-40" />,
  ssr: true,
});

export default async function Home() {
  const config = await getHomepageConfig();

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
