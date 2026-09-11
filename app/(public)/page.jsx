import nextDynamic from 'next/dynamic'
import { Suspense } from 'react'
import Hero from '@/components/Hero'
import { listCatalog } from '@/modules/catalog/index.js'

const BestSelling = nextDynamic(() => import('@/components/BestSelling'))

const HomepageTrust = nextDynamic(() => import('@/components/HomepageTrust'), {
  loading: () => <div className="h-28 w-full" aria-label="Loading trust section" />,
})

const PlatformHubs = nextDynamic(() => import('@/components/PlatformHubs'), {
  loading: () => <div className="h-80 w-full" aria-label="Loading platform hubs" />,
})

const StoresSection = nextDynamic(() => import('@/components/StoresSection'), {
  loading: () => <div className="h-64 w-full" aria-label="Loading stores section" />,
})

const CreatorsSection = nextDynamic(() => import('@/components/CreatorsSection'), {
  loading: () => <div className="h-[520px] w-full" aria-label="Loading creators section" />,
})

const HowItWorks = nextDynamic(() => import('@/components/HowItWorks'), {
  loading: () => <div className="h-80 w-full" aria-label="Loading how it works" />,
})

const Newsletter = nextDynamic(() => import('@/components/Newsletter'), {
  loading: () => <div className="h-64 w-full" aria-label="Loading newsletter" />,
})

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
