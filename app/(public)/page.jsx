import Hero from '@/components/Hero'
import BestSelling from '@/components/BestSelling'
import HowItWorks from '@/components/HowItWorks'
import Newsletter from '@/components/Newsletter'
import StoresSection from '@/components/StoresSection'
import CreatorsSection from '@/components/CreatorsSection'
import HomepageTrust from '@/components/HomepageTrust'
import PlatformHubs from '@/components/PlatformHubs'
import { listCatalog } from '@/modules/catalog/index.js'

export default async function Home() {
  const featuredProducts = await listCatalog({
    where: { isAvailable: true },
    pageSize: 8,
    count: false,
    include: { rating: true, store: true },
    orderBy: { createdAt: 'desc' },
  }).then((result) => result.products.map((product) => JSON.parse(JSON.stringify(product)))).catch(() => [])

  return (
    <main>
      <Hero />
      <HomepageTrust />
      <PlatformHubs />
      <BestSelling products={featuredProducts} />
      <StoresSection />
      <CreatorsSection />
      <HowItWorks />
      <Newsletter />
    </main>
  );
}
