import Link from "next/link";
import GuideAdminUpload from "@/components/GuideAdminUpload";
import { notFound } from "next/navigation";
import { findGuideBySlug } from "@/modules/content/index.js";
import { buildPdfProxyUrl } from "@/lib/pdfProxy";
import { createShareMetadata } from "@/lib/shareMetadata";

export const dynamic = "force-dynamic";

const guideInfo = {
  "modern-dance": {
    title: "Winning Modern Dance Guide",
    intro: "Build a winning modern dance piece with strong concept, precise formations, compelling music, and stage mastery.",
    sections: [
      {
        heading: "Start with a strong concept",
        body: "Choose a theme that is emotionally resonant and easy for judges to follow. Create contrast with levels, textures, and movement quality so the performance looks polished from every angle."
      },
      {
        heading: "Design memorable formations",
        body: "Use clear shapes, patterns, and transitions. Keep spacing even, maintain clean lines, and make sure every dancer knows their counts. Quick changes should be rehearsed until they are smooth and seamless."
      },
      {
        heading: "Connect movement to music",
        body: "Pick music with strong dynamics and use accents, pauses, and tempo changes to highlight key moments. Let the choreography tell a story rather than just fill the floor with action."
      },
      {
        heading: "Focus on performance quality",
        body: "Keep expressions strong, eyes engaged, and energy consistent. Every dancer should show confidence and commitment to the movement from start to finish."
      },
      {
        heading: "Fine-tune technical details",
        body: "Perfect timing, body alignment, and clean lines. Practice turns, jumps, and floorwork until they are secure and effortless. Judges reward polish and precision."
      }
    ]
  },
  "theatre-play": {
    title: "Winning Theatre Play Guide",
    intro: "Create a competitive theatre play with sharp storytelling, strong characters, effective staging, and emotional connection.",
    sections: [
      {
        heading: "Craft a compelling story",
        body: "Build a clear dramatic arc with defined stakes and a satisfying conclusion. Keep scenes focused and avoid unnecessary detours that dilute the main conflict."
      },
      {
        heading: "Develop strong characters",
        body: "Give each role a distinct voice and purpose. Make sure motivations are clear so performers can inhabit the characters with authenticity."
      },
      {
        heading: "Use stagecraft deliberately",
        body: "Design practical blocking, props, and transitions that support the story. Smooth scene changes and consistent pacing create professional flow."
      },
      {
        heading: "Polish dialogue and delivery",
        body: "Write dialogue that sounds natural and purposeful. Rehearse with emphasis, timing, and clarity so every line lands with impact."
      },
      {
        heading: "Engage the audience",
        body: "Focus on emotional truth. Strong eye contact, vocal variety, and physical presence keep viewers invested from start to finish."
      }
    ]
  }
};

const GuidePage = async ({ params }) => {
  const resolvedParams = await params;
  const slug = String(resolvedParams.slug || "").trim();
  const details = guideInfo[slug];

  const guide = await findGuideBySlug(slug);

  if (!details && !guide) {
    return notFound();
  }

  const title = details?.title || guide?.title || slug.replace(/-/g, " ");
  const intro = details?.intro || guide?.content || "Explore this guide to improve your performance and increase your chances of winning.";
  const guidePdfPreviewUrl = guide?.url ? buildPdfProxyUrl(guide.url, title, false) : null;
  const guidePdfDownloadUrl = guide?.url ? buildPdfProxyUrl(guide.url, title, true) : null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 py-12">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <Link href="/" className="text-slate-600 hover:text-slate-900 font-medium mb-6 inline-flex items-center gap-2">
          ← Back to Home
        </Link>

        <div className="rounded-[2rem] border border-slate-200 bg-white p-10 shadow-lg">
          <div className="mb-8">
            <p className="text-sm uppercase tracking-[0.3em] text-violet-500 font-semibold">Winning Guides</p>
            <h1 className="mt-4 text-4xl font-extrabold text-slate-900 sm:text-5xl">{title}</h1>
            <p className="mt-4 max-w-3xl text-lg leading-8 text-slate-600">{intro}</p>
          </div>

          {details?.sections?.map((section) => (
            <section key={section.heading} className="mb-8">
              <h2 className="text-2xl font-semibold text-slate-900">{section.heading}</h2>
              <p className="mt-3 text-slate-600 leading-7">{section.body}</p>
            </section>
          ))}

          {guide?.content && !details && (
            <section className="mb-8">
              <h2 className="text-2xl font-semibold text-slate-900">Guide details</h2>
              <p className="mt-3 text-slate-600 leading-7 whitespace-pre-line">{guide.content}</p>
            </section>
          )}

          <div className="rounded-3xl border border-slate-100 bg-slate-50 p-6 mb-8">
            <p className="text-sm font-medium text-slate-700">PDF Guide Preview</p>
            {guide?.url ? (
              <>
                <a
                  href={guidePdfDownloadUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-flex items-center justify-center rounded-full bg-violet-600 px-6 py-3 text-sm font-semibold text-white hover:bg-violet-500 transition"
                >
                  Open PDF Guide
                </a>
                <div className="mt-6 h-[680px] overflow-hidden rounded-3xl border border-slate-200">
                  <object
                    data={guidePdfPreviewUrl}
                    type="application/pdf"
                    width="100%"
                    height="100%"
                    className="h-full w-full"
                  >
                    <p className="p-6 text-sm text-slate-600">
                      Your browser cannot display this PDF inline. 
                      <a href={guidePdfDownloadUrl} target="_blank" rel="noreferrer" className="text-violet-600 hover:underline">
                        Click here to open or download the guide PDF.
                      </a>
                    </p>
                  </object>
                </div>
                <p className="mt-3 text-sm text-slate-500">
                  If the inline preview does not render, use the button above to open the PDF in a separate tab.
                </p>
              </>
            ) : (
              <div className="mt-4 rounded-3xl border border-dashed border-slate-300 bg-slate-100 p-8 text-slate-600">
                <p className="text-base font-semibold text-slate-900">No PDF available yet.</p>
                <p className="mt-2">The guide PDF will appear here once an admin uploads it.</p>
              </div>
            )}
          </div>

          <GuideAdminUpload slug={slug} initialUrl={guide?.url || ""} />
        </div>
      </div>
    </div>
  );
};

export async function generateMetadata({ params }) {
  const { slug: rawSlug } = await params;
  const slug = String(rawSlug || "").trim();
  const details = guideInfo[slug];
  const guide = await findGuideBySlug(slug);
  const title = details?.title || guide?.title || slug.replace(/-/g, " ");
  const description = details?.intro || guide?.content || "Explore this guide to improve your performance and increase your chances of winning.";

  return createShareMetadata({
    title: `${title} | NexaAfriqa Guides`,
    description,
    path: `/guides/${encodeURIComponent(slug)}`,
    type: "article",
  });
}

export default GuidePage;
