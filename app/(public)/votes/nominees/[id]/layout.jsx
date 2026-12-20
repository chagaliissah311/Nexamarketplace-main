import { getNomineeForShare } from "@/modules/voting";
import { createShareMetadata } from "@/lib/shareMetadata";

export async function generateMetadata({ params }) {
  const { id } = await params;
  const path = `/votes/nominees/${encodeURIComponent(id)}`;
  const nominee = await getNomineeForShare(id);

  if (!nominee) {
    return createShareMetadata({
      title: "Nominee not found | NexaAfriqa Votes",
      description: "This nominee profile is unavailable.",
      path,
      noindex: true,
    });
  }

  return createShareMetadata({
    title: `${nominee.name} | NexaAfriqa Votes`,
    description: nominee.bio || `Learn about ${nominee.name} and vote in ${nominee.category.replace(/_/g, " ")} on NexaAfriqa.`,
    path,
    image: nominee.imageUrl || undefined,
    type: "article",
  });
}

export default function NomineeLayout({ children }) {
  return children;
}