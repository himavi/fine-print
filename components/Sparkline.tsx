import { usd } from "@/lib/format";

// 7-day hourly close from CoinGecko pool OHLCV, drawn as a quiet line with a volume rug.
export function Sparkline({ points }: { points: { t: number; c: number; v: number }[] }) {
  if (points.length < 2) return <p className="muted small">Not enough price history yet.</p>;
  const W = 600;
  const H = 120;
  const pad = 4;
  const cs = points.map((p) => p.c);
  const lo = Math.min(...cs);
  const hi = Math.max(...cs);
  const t0 = points[0].t;
  const t1 = points.at(-1)!.t;
  const x = (t: number) => pad + ((t - t0) / Math.max(t1 - t0, 1)) * (W - 2 * pad);
  const y = (c: number) => (hi === lo ? H / 2 : pad + (1 - (c - lo) / (hi - lo)) * (H - 30));
  const vmax = Math.max(...points.map((p) => p.v), 1);
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.c).toFixed(1)}`).join(" ");
  const change = ((cs.at(-1)! - cs[0]) / cs[0]) * 100;
  return (
    <>
    <svg className="spark" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`Price over the period: ${change >= 0 ? "up" : "down"} ${Math.abs(change).toFixed(1)}%`}>
      {points.map((p) => (
        <rect key={p.t} x={x(p.t) - 1} y={H - 2 - (p.v / vmax) * 20} width={2} height={(p.v / vmax) * 20} fill="var(--rule)" />
      ))}
      <path d={d} fill="none" stroke="var(--ink)" strokeWidth={1.6} vectorEffect="non-scaling-stroke" />
    </svg>
    <p className="small muted num" style={{ margin: "4px 0 0" }}>
      Low {usd(lo, { precise: true })} · High {usd(hi, { precise: true })} · {change >= 0 ? "+" : ""}
      {change.toFixed(1)}% over the period
    </p>
    </>
  );
}
