import Hero from '@/components/Hero'
import BestSelling from '@/components/BestSelling'
import CommunityResources from '@/components/CommunityResources'
import HowItWorks from '@/components/HowItWorks'
import Newsletter from '@/components/Newsletter'
import StoresSection from '@/components/StoresSection'
import CreatorsSection from '@/components/CreatorsSection'
import AgricultureSection from '@/components/AgricultureSection'
import EducationSection from '@/components/EducationSection'
import HomepageLiveVoting from '@/components/HomepageLiveVoting'

export default function Home() {

  return (
    <main>
      <Hero />
      <CreatorsSection />
      <HomepageLiveVoting />
      <BestSelling />
      <CommunityResources />
      <StoresSection />
      <AgricultureSection />
      <EducationSection />
      <HowItWorks />
      <Newsletter />
    </main>
  );
}
