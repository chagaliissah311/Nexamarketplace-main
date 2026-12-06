import { ImageResponse } from "next/og";

export const alt = "NexaAfriqa — Shop, Book, Learn and Connect Across Kenya";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "64px 76px",
        background: "linear-gradient(130deg, #111827 0%, #312e81 58%, #6d28d9 100%)",
        color: "#ffffff",
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 24, fontWeight: 700, letterSpacing: 2 }}>
        <div style={{ width: 14, height: 48, borderRadius: 8, background: "#c4b5fd" }} />
        NEXAAFRIQA
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 22, maxWidth: 970 }}>
        <div style={{ fontSize: 62, fontWeight: 750, lineHeight: 1.08 }}>Shop, book, learn and connect.</div>
        <div style={{ color: "#e0e7ff", fontSize: 30, lineHeight: 1.35 }}>
          Discover trusted Kenyan products, services, events and local talent.
        </div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", color: "#ddd6fe", fontSize: 20 }}>
        <span>A marketplace built for Kenya</span>
        <span>nexaafriqa.com</span>
      </div>
    </div>,
    size,
  );
}
