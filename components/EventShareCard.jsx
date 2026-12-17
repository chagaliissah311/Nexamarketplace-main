export default function EventShareCard({ imageData, title, venue, eventDate, description }) {
  return <div style={{ width: "100%", height: "100%", display: "flex", background: "#f59e0b", color: "#111827", fontFamily: "sans-serif" }}>
    <div style={{ width: "58%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "54px 58px", background: "#ffb000" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 22, fontWeight: 800, color: "#111827" }}>
        <span style={{ background: "#dc2626", color: "#ffffff", padding: "8px 12px" }}>N</span>
        NEXAAFRIQA <span style={{ color: "#b91c1c" }}>EVENTS</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ width: 72, height: 6, background: "#dc2626" }} />
        <div style={{ fontSize: title.length > 36 ? 48 : 64, lineHeight: 1.08, fontWeight: 800, maxHeight: 150, overflow: "hidden" }}>{title}</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 9, fontSize: 23, fontWeight: 650 }}>
          <div>{eventDate}</div>
          <div>{venue}</div>
        </div>
        <div style={{ color: "#3f3f46", fontSize: 18, lineHeight: 1.3, maxHeight: 70, overflow: "hidden" }}>{description}</div>
      </div>
      <div style={{ color: "#7f1d1d", fontSize: 19, fontWeight: 700 }}>Tickets and event details at nexaafriqa.com</div>
    </div>
    <div style={{ width: "42%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", padding: 28, background: "#fef3c7" }}>
      {imageData ? <img src={imageData} alt="" style={{ width: "100%", height: "100%", objectFit: "contain" }} /> : <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: "100%", height: "100%", background: "#111827", color: "#ffffff", fontSize: 40, fontWeight: 800, textAlign: "center", padding: 30 }}>LIVE EVENT</div>}
    </div>
  </div>;
}
