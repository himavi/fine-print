import type { ActiveRow } from "@/lib/snapshot-types";
import { holderPowers, liq, vol24, POWER_LABELS } from "@/lib/census";
import { dexName, sym, usd } from "@/lib/format";

// One row per venue, every sampled token placed by the liquidity of its most liquid pool (log scale).
// Filled stamp-red dots keep at least one power over holders; hollow dots keep none.

const W = 1000;
const LEFT = 132;
const RIGHT = 16;
const ROW = 34;
const TOP = 8;
const MIN = 1; // 10^1 = $10
const MAX = 8; // 10^8 = $100M

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

export function StripChart({ rows }: { rows: ActiveRow[] }) {
  const counts = new Map<string, number>();
  for (const r of rows) counts.set(r.dex, (counts.get(r.dex) ?? 0) + 1);
  const venues = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([d]) => d);
  const H = TOP + venues.length * ROW + 30;
  const x = (usdv: number) => {
    const l = Math.log10(Math.max(usdv, 10 ** MIN));
    return LEFT + ((Math.min(l, MAX) - MIN) / (MAX - MIN)) * (W - LEFT - RIGHT);
  };
  const ticks = [1, 2, 3, 4, 5, 6, 7, 8];
  const withPowers = rows.filter((r) => holderPowers(r).length).length;
  return (
    <figure className="strip" style={{ margin: 0 }}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${rows.length} long-tail Solana tokens placed by pool depth across ${venues.length} venues; ${withPowers} keep a power over holders.`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={x(10 ** t)} x2={x(10 ** t)} y1={TOP - 4} y2={H - 24} stroke="var(--rule-soft)" strokeWidth={1} />
            <text x={x(10 ** t)} y={H - 8} textAnchor="middle" fontSize={12} fill="var(--ink-3)">
              {t === 1 ? "≤$10" : usd(10 ** t)}
            </text>
          </g>
        ))}
        <rect x={x(10)} y={TOP - 4} width={x(1000) - x(10)} height={H - 24 - TOP + 4} fill="var(--stamp-soft)" opacity={0.45} />
        <text x={x(10) + 6} y={H - 30} fontSize={12} fill="var(--stamp)">
          under $1k liquidity
        </text>
        {venues.map((v, i) => {
          const cy = TOP + i * ROW + ROW / 2;
          const pinned = rows.filter((r) => r.dex === v && liq(r) <= 10).length;
          return (
            <g key={v}>
              <line x1={LEFT} x2={W - RIGHT} y1={cy} y2={cy} stroke="var(--rule)" strokeWidth={1} />
              {pinned > 1 && (
                <text
                  x={x(10) + 12}
                  y={cy + 4}
                  fontSize={12}
                  fontWeight={650}
                  fill="var(--stamp)"
                  stroke="var(--sheet)"
                  strokeWidth={4}
                  strokeLinejoin="round"
                  paintOrder="stroke"
                >
                  {pinned} at $10 or less
                </text>
              )}
              <text x={LEFT - 12} y={cy + 4} textAnchor="end" fontSize={13} fill="var(--ink-2)">
                {dexName(v)}
              </text>
            </g>
          );
        })}
        {rows.map((r) => {
          const i = venues.indexOf(r.dex);
          const cy = TOP + i * ROW + ROW / 2 + (hash(r.mint) - 0.5) * (ROW - 12);
          const p = holderPowers(r);
          const label = `${sym(r.symbol, r.mint.slice(0, 6))}: ${usd(liq(r))} liquidity, ${usd(vol24(r))} 24h volume. ${
            p.length ? "Powers: " + p.map((q) => POWER_LABELS[q.id]).join(", ") : "No powers over holders"
          }.`;
          return (
            <a key={r.mint} href={`/token/${r.mint}`}>
              <circle
                cx={x(liq(r))}
                cy={cy}
                r={p.length ? 5.5 : 4.5}
                fill={p.length ? "var(--stamp)" : "var(--sheet)"}
                stroke={p.length ? "var(--stamp)" : "var(--ink)"}
                strokeWidth={1.3}
                fillOpacity={p.length ? 0.9 : 1}
              >
                <title>{label}</title>
              </circle>
            </a>
          );
        })}
      </svg>
      <p className="strip-hint" aria-hidden>
        Scroll sideways to see the whole chart.
      </p>
      <figcaption className="legend">
        <span>
          <span className="dot-key" style={{ background: "var(--stamp)" }} />
          Someone can still mint, freeze, pause, tax, hook or move holders&apos; tokens ({withPowers})
        </span>
        <span>
          <span className="dot-key" style={{ border: "1.3px solid var(--ink)", background: "var(--sheet)" }} />
          No power over holders ({rows.length - withPowers})
        </span>
        <span>Position: liquidity of the token&apos;s most liquid pool; row: the venue it was sampled from. Hover a dot for details, click to read its fine print.</span>
      </figcaption>
    </figure>
  );
}
