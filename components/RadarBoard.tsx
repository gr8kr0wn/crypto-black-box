"use client";
import { useMemo, useState } from "react";
import type { Narrative } from "@/lib/radar";
import type { MarketCoin } from "@/lib/cg";
import { pctf, usd, price } from "@/lib/format";
import { TokenIcon } from "./ui";
import { CgBadge } from "./Attribution";

export default function RadarBoard({ data }: { data: Narrative[] }) {
  const [filter, setFilter] = useState<"all" | "solana" | "heating" | "cooling">("all");
  const [open, setOpen] = useState<string | null>(null);
  const [coins, setCoins] = useState<Record<string, MarketCoin[] | "loading" | "error">>({});

  const list = useMemo(() => {
    let l = data;
    if (filter === "solana") l = l.filter((n) => n.solana);
    if (filter === "heating") l = l.filter((n) => n.change24 > 0).sort((a, b) => b.change24 - a.change24);
    if (filter === "cooling") l = [...l].sort((a, b) => a.change24 - b.change24).filter((n) => n.change24 < 0);
    return l.slice(0, 40);
  }, [data, filter]);

  const top = data.slice(0, 18);

  async function toggle(id: string) {
    setOpen(open === id ? null : id);
    if (coins[id]) return;
    setCoins((c) => ({ ...c, [id]: "loading" }));
    try {
      const r = await fetch(`/api/category?id=${encodeURIComponent(id)}`);
      if (!r.ok) throw new Error();
      const j = await r.json();
      setCoins((c) => ({ ...c, [id]: j }));
    } catch {
      setCoins((c) => ({ ...c, [id]: "error" }));
    }
  }

  return (
    <div className="space-y-5">
      {/* Radar sweep visual */}
      <section className="panel grid gap-6 p-4 sm:p-5 lg:grid-cols-[360px_1fr]">
        <RadarScope items={top} />
        <div className="min-w-0">
          <div className="mb-3 flex items-center justify-between"><div className="label">Momentum leaders</div><CgBadge /></div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {data.slice(0, 8).map((n, i) => (
              <button key={n.id} onClick={() => toggle(n.id)} className="flex w-full min-w-0 items-center gap-3 rounded-xl border border-white/[0.06] bg-ink-850 p-3 text-left hover:border-signal/30">
                <span className="font-mono text-xs text-white/30">{String(i + 1).padStart(2, "0")}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm text-white">{n.name}</div>
                  <div className="font-mono text-[11px] text-white/35">
                    mcap {usd(n.marketCap)} · turnover {(n.turnover * 100).toFixed(1)}%
                  </div>
                </div>
                <div className="text-right">
                  <div className={`font-mono text-sm ${n.change24 >= 0 ? "up" : "down"}`}>{pctf(n.change24)}</div>
                  {n.trendingBoost && <div className="font-mono text-[9px] text-signal">TRENDING</div>}
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="flex flex-wrap items-center gap-2 px-5 pt-4">
          <CgBadge className="order-last ml-auto" />
          {(["all", "solana", "heating", "cooling"] as const).map((f) => (
            <button key={f} onClick={() => setFilter(f)} className={`chip py-1 capitalize ${filter === f ? "border-signal/50 text-signal" : "text-white/50"}`}>
              {f === "solana" ? "Solana ecosystem" : f}
            </button>
          ))}
        </div>
        <ul className="mt-3 divide-y divide-white/[0.05]">
          {list.map((n) => (
            <li key={n.id}>
              <button onClick={() => toggle(n.id)} className="flex w-full items-center gap-4 px-5 py-3 text-left hover:bg-white/[0.02]">
                <div className="flex -space-x-2">
                  {n.topImages.slice(0, 3).map((s, i) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={i} src={s} alt="" className="h-6 w-6 rounded-full border border-ink-900 bg-ink-800" />
                  ))}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm text-white">{n.name}</div>
                  <div className="font-mono text-[11px] text-white/35">
                    {usd(n.marketCap)} mcap · {usd(n.volume24)} vol
                  </div>
                </div>
                <div className="hidden w-48 sm:block">
                  <div className="h-1.5 rounded bg-white/5">
                    <div className="h-1.5 rounded bg-signal/80" style={{ width: `${n.momentum}%` }} />
                  </div>
                </div>
                <div className={`w-16 text-right font-mono text-sm ${n.change24 >= 0 ? "up" : "down"}`}>{pctf(n.change24)}</div>
                <span className="text-white/30">{open === n.id ? "−" : "+"}</span>
              </button>
              {open === n.id && (
                <div className="bg-ink-950/50 px-5 py-3">
                  {coins[n.id] === "loading" && <div className="scan h-16 rounded-lg bg-white/[0.02]" />}
                  {coins[n.id] === "error" && <div className="text-xs text-down">Couldn&apos;t load tokens (rate limit). Try again shortly.</div>}
                  {Array.isArray(coins[n.id]) && (
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                      {(coins[n.id] as MarketCoin[]).map((c) => (
                        <div key={c.id} className="flex items-center gap-2 rounded-lg border border-white/[0.06] p-2">
                          <TokenIcon src={c.image} sym={c.symbol} size={22} />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs text-white">{c.symbol.toUpperCase()}</div>
                            <div className="font-mono text-[10px] text-white/35">{price(c.price)}</div>
                          </div>
                          <div className="text-right font-mono text-[11px]">
                            <div className={c.change24 >= 0 ? "up" : "down"}>{pctf(c.change24, 0)}</div>
                            <div className={`opacity-60 ${c.change7d >= 0 ? "up" : "down"}`}>7d {pctf(c.change7d, 0)}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function RadarScope({ items }: { items: Narrative[] }) {
  const R = 150;
  const list = items.slice(0, 14);
  // Rank decides distance from the centre (stronger = closer); golden-angle spacing keeps dots apart.
  const pts = list.map((n, i) => {
    const a = i * 2.39996 - Math.PI / 2;
    const d = 26 + (i / Math.max(1, list.length - 1)) * (R - 40);
    return { n, x: Math.cos(a) * d, y: Math.sin(a) * d, i };
  });
  // Label the strongest few, skipping any label that would collide with one already placed.
  const placed: { x: number; y: number; w: number }[] = [];
  const side = new Map<string, boolean>(); // id -> label on the right?
  const clear = (lx: number, ly: number, w: number, self: string) =>
    !placed.some((q) => Math.abs(q.y - ly) < 14 && lx < q.x + q.w && q.x < lx + w) &&
    !pts.some((p) => p.n.id !== self && Math.abs(p.y - ly) < 11 && p.x > lx - 6 && p.x < lx + w + 6);
  for (const { n, x, y, i } of pts) {
    if (i >= 6 || side.size >= 4) continue;
    const w = Math.min(n.name.length, 13) * 6.2 + 4;
    const pref = x >= 0;
    for (const right of [pref, !pref]) {
      const lx = right ? x + 9 : x - 9 - w;
      if (lx < -160 || lx + w > 160) continue;
      if (clear(lx, y, w, n.id)) {
        placed.push({ x: lx, y, w });
        side.set(n.id, right);
        break;
      }
    }
  }
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[320px]">
      <svg viewBox="-165 -165 330 330" className="h-full w-full overflow-visible">
        {[40, 80, 120, 155].map((r) => (
          <circle key={r} r={r} fill="none" stroke="rgba(255,255,255,0.07)" />
        ))}
        <line x1={-155} x2={155} y1={0} y2={0} stroke="rgba(255,255,255,0.05)" />
        <line y1={-155} y2={155} x1={0} x2={0} stroke="rgba(255,255,255,0.05)" />
        <g className="radar-sweep">
          <path d={`M0 0 L155 0 A155 155 0 0 0 ${155 * Math.cos(-0.7)} ${155 * Math.sin(-0.7)} Z`} fill="url(#sweep)" />
        </g>
        <defs>
          <radialGradient id="sweep">
            <stop offset="0%" stopColor="#f5b83d" stopOpacity="0" />
            <stop offset="100%" stopColor="#f5b83d" stopOpacity="0.22" />
          </radialGradient>
        </defs>
        {pts.map(({ n, x, y, i }) => {
          const hot = n.change24 >= 0;
          const r = 3.5 + Math.max(0, Math.min(5, Math.log10(Math.max(n.marketCap, 1e7)) - 7) * 1.6);
          const right = side.get(n.id) ?? x >= 0;
          const label = n.name.length > 13 ? n.name.slice(0, 12) + "…" : n.name;
          return (
            <g key={n.id}>
              <circle cx={x} cy={y} r={r + 4} fill={hot ? "#3ddc97" : "#ff5c7a"} opacity={0.12} />
              <circle cx={x} cy={y} r={r} fill={hot ? "#3ddc97" : "#ff5c7a"}>
                <title>{`${n.name} ${n.change24.toFixed(1)}%`}</title>
              </circle>
              {side.has(n.id) && (
                <text x={x + (right ? r + 5 : -(r + 5))} y={y + 3.5} textAnchor={right ? "start" : "end"} fontSize="10" fill="rgba(255,255,255,0.8)" fontFamily="var(--font-mono)" paintOrder="stroke" stroke="#0a0e14" strokeWidth="3">
                  {label}
                </text>
              )}
            </g>
          );
        })}
        <circle r={3} fill="#f5b83d" />
      </svg>
      <style>{`.radar-sweep{transform-origin:0 0;animation:radar-spin 6s linear infinite}@keyframes radar-spin{to{transform:rotate(360deg)}}`}</style>
      <div className="mt-1 text-center font-mono text-[10px] text-white/35">closer to centre = stronger momentum</div>
    </div>
  );
}
