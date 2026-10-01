import { ImageResponse } from "next/og";
import { getPublicCampaignBySlug } from "@/modules/fundraising";

export const alt = "Fundraising campaign";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpenGraphImage({ params }) {
  const { slug } = await params;
  const campaign = await getPublicCampaignBySlug(slug);
  if (!campaign) throw new Error("CAMPAIGN_NOT_FOUND");
  const raised = (Number(campaign.raisedAmountCents) / 100).toLocaleString("en-KE", { maximumFractionDigits: 0 });
  const goal = (Number(campaign.goalAmountCents) / 100).toLocaleString("en-KE", { maximumFractionDigits: 0 });
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", background: "#0b3a2e", color: "#fff", fontFamily: "sans-serif" }}>
      <div style={{ width: "72%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "64px 62px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14, color: "#bde5d4", fontSize: 22, fontWeight: 700 }}>NEXAAFRIQA <span style={{ color: "#f0c766" }}>FUNDRAISING</span></div>
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <div style={{ width: 88, height: 7, background: "#f0c766" }} />
          <div style={{ fontSize: campaign.title.length > 56 ? 46 : 58, fontWeight: 750, lineHeight: 1.12, maxHeight: 250, overflow: "hidden" }}>{campaign.title.slice(0, 125)}</div>
          <div style={{ color: "#d2ded8", fontSize: 23, lineHeight: 1.35 }}>{campaign.summary.slice(0, 105)}</div>
        </div>
        <div style={{ fontSize: 21, color: "#bde5d4" }}>Give with confidence. Follow the campaign.</div>
      </div>
      <div style={{ width: "28%", display: "flex", flexDirection: "column", justifyContent: "center", gap: 28, padding: 36, background: "#f0c766", color: "#15382f" }}>
        <div style={{ fontSize: 18, textTransform: "uppercase", fontWeight: 700 }}>Raised so far</div>
        <div style={{ fontSize: 43, fontWeight: 750 }}>KES {raised}</div>
        <div style={{ width: "100%", height: 1, background: "#9a7834" }} />
        <div style={{ fontSize: 17, textTransform: "uppercase", fontWeight: 700 }}>Goal</div>
        <div style={{ fontSize: 28, fontWeight: 700 }}>KES {goal}</div>
        <div style={{ fontSize: 18 }}>Verified payment tracking</div>
      </div>
    </div>,
    size,
  );
}