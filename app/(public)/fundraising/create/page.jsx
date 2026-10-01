import Link from 'next/link';
import CampaignWizard from '@/components/fundraising/CampaignWizard';
import { getPublicFundraisingCategories } from '@/modules/fundraising';

export const dynamic = 'force-dynamic';

export default async function FundraisingCreatePage() {
  const categories = await getPublicFundraisingCategories();

  return (
    <>
      <div className="mx-auto flex max-w-4xl justify-end px-4 pt-5">
        <Link href="/fundraising/kyc" className="text-sm font-semibold text-emerald-800 hover:underline">Creator verification</Link>
      </div>
      <CampaignWizard categories={categories} />
    </>
  );
}
