import { ImageResponse } from "next/og";
import { latestCensus } from "@/lib/snapshots";
import { census } from "@/lib/census";
import { utc } from "@/lib/format";

// Social card for the home page, generated at build time from the same committed snapshot the page shows.
export const alt = "Fine Print: a census of the Solana long tail, CoinGecko onchain data checked against the Solana chain";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  const snap = latestCensus();
  const c = snap ? census(snap) : null;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#e9edf5",
          color: "#1a2456",
          padding: "64px 72px",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div style={{ fontSize: 40, fontWeight: 800 }}>Fine Print</div>
          <div style={{ fontSize: 26, color: "#4f5a88" }}>the Solana long tail, read clause by clause</div>
        </div>
        <div style={{ display: "flex", fontSize: 58, fontWeight: 800, lineHeight: 1.08, letterSpacing: "-0.02em" }}>
          {c?.headline ?? "Who can still mint, freeze, pause or move holders' tokens."}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", fontSize: 24, color: "#4f5a88" }}>
          <div style={{ display: "flex" }}>{snap ? `Census of ${c?.n} tokens, ${utc(snap.takenAt)}` : "Live census"}</div>
          <div
            style={{
              display: "flex",
              color: "#c3263f",
              border: "4px solid #c3263f",
              borderRadius: 6,
              padding: "6px 16px",
              fontWeight: 800,
              transform: "rotate(-4deg)",
            }}
          >
            Read this
          </div>
        </div>
      </div>
    ),
    size,
  );
}
