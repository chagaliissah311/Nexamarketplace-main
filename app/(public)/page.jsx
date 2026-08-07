import Hero from '@/components/Hero'
import CategoriesMarquee from '@/components/CategoriesMarquee'
import BestSelling from '@/components/BestSelling'
import CommunityResources from '@/components/CommunityResources'
import HowItWorks from '@/components/HowItWorks'
import Newsletter from '@/components/Newsletter'
import ResourcesSection from '@/components/ResourcesSection'
import StoresSection from '@/components/StoresSection'
import CreatorsSection from '@/components/CreatorsSection'
import AgricultureSection from '@/components/AgricultureSection'
import EducationSection from '@/components/EducationSection'
import HomepageLiveVoting from '@/components/HomepageLiveVoting'

export default function Home() {
  return (
    <main>
      <Hero />

      {/* Creators & Talent (rebranded) */}
      <CreatorsSection />

      {/* Live Voting */}
      <HomepageLiveVoting />

      {/* Existing category marquee */}
      <CategoriesMarquee />

      {/* Best selling / entertainment showcase */}
      <BestSelling />

      {/* Community Resources */}
      <CommunityResources />

      {/* Business & Stores */}
      <StoresSection />

      {/* Agriculture Section */}
      <AgricultureSection />

      {/* Education & Schools */}
      <EducationSection />

      {/* How Nexa Works */}
      <HowItWorks />

      {/* Newsletter */}
      <Newsletter />
    </main>
  )
}
