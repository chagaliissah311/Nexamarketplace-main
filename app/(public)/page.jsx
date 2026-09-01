import { Suspense } from 'react'
import Hero from '@/components/Hero'
import BestSelling from '@/components/BestSelling'
import HowItWorks from '@/components/HowItWorks'
import Newsletter from '@/components/Newsletter'
import StoresSection from '@/components/StoresSection'
import CreatorsSection from '@/components/CreatorsSection'
import HomepageTrust from '@/components/HomepageTrust'
import PlatformHubs from '@/components/PlatformHubs'
import { listCatalog } from '@/modules/catalog/index.js'

export const dynamic = 'force-dynamic'

async function FeaturedProducts() {
  const featuredProducts = await listCatalog({
    where: { isAvailable: true },
    pageSize: 8,
    count: false,
    include: { rating: true, store: true },
    orderBy: { createdAt: 'desc' },
  }).then((result) => result.products.map((product) => JSON.parse(JSON.stringify(product)))).catch(() => [])

  return <BestSelling products={featuredProducts} />
}

export default function Home() {
  return (
    <main>
      <Hero />
      <HomepageTrust />
      <PlatformHubs />
      <Suspense fallback={null}>
        <FeaturedProducts />
      </Suspense>
      <StoresSection />
      <CreatorsSection />
      <HowItWorks />
      <Newsletter />
    </main>
  );
}
