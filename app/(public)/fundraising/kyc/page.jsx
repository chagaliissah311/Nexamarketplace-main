import CreatorKycForm from "@/components/fundraising/CreatorKycForm";
import { createShareMetadata } from "@/lib/shareMetadata";

export const metadata = createShareMetadata({
  title: "Creator verification | NexaAfriqa Fundraising",
  description: "Verify your creator account to request campaign payouts.",
  path: "/fundraising/kyc",
  noindex: true,
});

export default function FundraisingKycPage() {
  return <CreatorKycForm />;
}