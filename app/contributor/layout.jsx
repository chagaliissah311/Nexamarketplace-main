import ContributorLayout from "@/components/contributor/ContributorLayout";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { getContributorProfile } from "@/modules/contributions/index.js";

export const metadata = {
  title: "Contributor Portal - NexaAfriqa",
  description: "NexaAfriqa contributor management portal.",
  robots: { index: false, follow: false, nocache: true },
};

// Serialize Decimal and Date objects for client component
function serializeProfile(profile) {
  if (!profile) return null;
  
  return {
    ...profile,
    commissionRate: profile.commissionRate ? Number(profile.commissionRate) : 0,
    totalEarnings: profile.totalEarnings ? Number(profile.totalEarnings) : 0,
    createdAt: profile.createdAt ? profile.createdAt.toISOString() : null,
    updatedAt: profile.updatedAt ? profile.updatedAt.toISOString() : null,
    verifiedAt: profile.verifiedAt ? profile.verifiedAt.toISOString() : null,
    _meta: profile._meta ? {
      ...profile._meta,
      totalEarnings: profile._meta.totalEarnings ? Number(profile._meta.totalEarnings) : 0,
      totalRevenue: profile._meta.totalRevenue ? Number(profile._meta.totalRevenue) : 0,
      topDownloads: profile._meta.topDownloads ? profile._meta.topDownloads.map(item => ({
        ...item,
        revenue: item.revenue ? Number(item.revenue) : 0,
      })) : [],
    } : null,
  };
}

export default async function ContributorRootLayout({ children }) {
  const { userId } = await auth();
  if (!userId) {
    redirect("/sign-in");
  }

  const profile = await getContributorProfile(userId, false).catch(() => null);

  if (!profile) {
    redirect("/join-contributor");
  }

  const serializedProfile = serializeProfile(profile);

  return <ContributorLayout initialProfile={serializedProfile}>{children}</ContributorLayout>;
}
