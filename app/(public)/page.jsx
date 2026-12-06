import { Suspense } from 'react'
import Hero from '@/components/Hero'
import HomepageShowcase from '@/components/HomepageShowcase'
import { listCatalog } from '@/modules/catalog/index.js'
import BestSelling from '@/components/BestSelling'
import HomepageTrust from '@/components/HomepageTrust'
import PlatformHubs from '@/components/PlatformHubs'
import StoresSection from '@/components/StoresSection'
import CreatorsSection from '@/components/CreatorsSection'
import HowItWorks from '@/components/HowItWorks'
import Newsletter from '@/components/Newsletter'
import { createShareMetadata } from '@/lib/shareMetadata'

export const dynamic = 'force-dynamic'

export const metadata = createShareMetadata({
  title: 'NexaAfriqa — Shop, Book, Learn and Connect Across Kenya',
  description: 'Discover verified sellers, local services, rentals, creators, and learning resources in one trusted Kenyan marketplace.',
  path: '/',
})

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
      <HomepageShowcase />
      <Hero />
      <HomepageTrust />
      <PlatformHubs />
      <Suspense fallback={null}>
        <FeaturedProducts />
      </Suspense>
      <Suspense fallback={<div className="h-64 w-full" aria-label="Loading stores section" />}>
        <StoresSection />
      </Suspense>
      <CreatorsSection />
      <HowItWorks />
      <Newsletter />
    </main>
  );
}
