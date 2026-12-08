import { ImageResponse } from "next/og";
import { buildReport, type Report } from "@/lib/report";
import { isAddress } from "@/lib/solana";
import { rendered, short, utc } from "@/lib/format";
import { highlights, shareSymbol, type Highlight } from "@/lib/share";

// Per-token social card: the token's symbol and its two or three most striking clauses, from the same report the page
// builds. A slow or failed read falls back to a plain card that is cached only briefly.
export const alt = "Fine Print: what this Solana token's mint account allows, who holds it and how deep its exit is";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const INK = "#1a2456";
const INK2 = "#4f5a88";
const STAMP = "#c3263f";
const CLEAR = "#23795a";
const OK_CACHE = "public, max-age=600, s-maxage=1800, stale-while-revalidate=86400";
const SHORT_CACHE = "public, max-age=60, s-maxage=60";

function frame(children: React.ReactNode, footer: string) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        background: "#e9edf5",
        color: INK,
        padding: "52px 64px 44px",
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 28 }}>
        <div style={{ display: "flex", fontWeight: 800 }}>Fine Print</div>
        <div style={{ display: "flex", color: INK2 }}>the Solana long tail, read clause by clause</div>
      </div>
      {children}
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 22, color: INK2, marginTop: "auto" }}>
        <div style={{ display: "flex" }}>{footer}</div>
        <div style={{ display: "flex" }}>CoinGecko onchain data + Solana RPC</div>
      </div>
    </div>
  );
}

function Row({ h, font }: { h: Highlight; font: number }) {
  const c = h.tone === "read" ? STAMP : CLEAR;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 26, padding: `${font > 34 ? 16 : 12}px 0`, borderBottom: "1px solid #b9c1dc" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          width: 150,
          flexShrink: 0,
          color: c,
          border: `3px solid ${c}`,
          borderRadius: 5,
          padding: "4px 0",
          fontSize: 22,
          fontWeight: 800,
          transform: "rotate(-3deg)",
        }}
      >
        {h.tone === "read" ? "Read this" : "Clear"}
      </div>
      <div style={{ display: "flex", fontSize: font, lineHeight: 1.2, fontWeight: 600 }}>{h.text}</div>
    </div>
  );
}

function fallback(mint: string) {
  return new ImageResponse(
    frame(
      <div style={{ display: "flex", flexDirection: "column", marginTop: 70 }}>
        <div style={{ display: "flex", fontSize: 40, color: INK2 }}>{isAddress(mint) ? `Token ${short(mint, 6)}` : "Solana token"}</div>
        <div style={{ display: "flex", fontSize: 62, fontWeight: 800, lineHeight: 1.1, marginTop: 18, letterSpacing: "-0.02em" }}>
          Who can still mint, freeze, pause or move holders&apos; tokens?
        </div>
      </div>,
      "Read the fine print live",
    ),
    { ...size, headers: { "cache-control": SHORT_CACHE } },
  );
}

async function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | null> {
  let t: ReturnType<typeof setTimeout> | undefined;
  const timer = new Promise<null>((res) => (t = setTimeout(() => res(null), ms)));
  try {
    return await Promise.race([p, timer]);
  } finally {
    clearTimeout(t);
  }
}

export default async function Image({ params }: { params: Promise<{ mint: string }> }) {
  const { mint } = await params;
  if (!isAddress(mint)) return fallback(mint);
  let r: Report | null = null;
  try {
    r = await withTimeout(buildReport(mint), 9000);
  } catch {
    r = null;
  }
  const lines = r ? highlights(r, 3) : [];
  if (!r || !lines.length) return fallback(mint);

  const symbol = shareSymbol(r);
  const fullName = rendered(r.info?.name);
  const name = fullName.length > 30 ? `${fullName.slice(0, 28).trimEnd()}…` : fullName;
  // Lines that wrap to two rows (about 55 characters at 36px): shrink the type when two or more do, so three rows fit.
  const font = lines.filter((h) => h.text.length > 55).length >= 2 ? 32 : 36;
  const flagged = r.clauses.filter((c) => c.status === "read").length;
  return new ImageResponse(
    frame(
      <div style={{ display: "flex", flexDirection: "column", marginTop: 30 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 22 }}>
          <div style={{ display: "flex", flexShrink: 0, fontSize: 76, fontWeight: 800, letterSpacing: "-0.02em" }}>{symbol.slice(0, 14)}</div>
          {name && name !== symbol && symbol.length + name.length <= 34 && <div style={{ display: "flex", fontSize: 32, color: INK2, whiteSpace: "nowrap" }}>{name}</div>}
          <div style={{ display: "flex", flexShrink: 0, whiteSpace: "nowrap", fontSize: 28, color: flagged ? STAMP : CLEAR, marginLeft: "auto", fontWeight: 700 }}>
            {flagged ? `${flagged} clause${flagged > 1 ? "s" : ""} to read` : "No clauses flagged"}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 18, borderTop: `3px solid ${INK}` }}>
          {lines.map((h, i) => (
            <Row key={i} h={h} font={font} />
          ))}
        </div>
      </div>,
      `${short(mint, 6)} · read ${utc(r.generatedAt)}`,
    ),
    { ...size, headers: { "cache-control": r.errors.length ? SHORT_CACHE : OK_CACHE } },
  );
}
