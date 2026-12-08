"use client";
import { useMemo, useState } from "react";
import type { Narrative } from "@/lib/radar";
import type { MarketCoin } from "@/lib/cg";
import { pctf, usd, price } from "@/lib/format";
import { TokenIcon } from "./ui";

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
      <section className="panel grid gap-6 p-5 lg:grid-cols-[360px_1fr]">
        <RadarScope items={top} />
        <div>
          <div className="label mb-3">Momentum leaders</div>
          <div className="grid gap-2 sm:grid-cols-2">
            {data.slice(0, 8).map((n, i) => (
              <button key={n.id} onClick={() => toggle(n.id)} className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-ink-850 p-3 text-left hover:border-signal/30">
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
  const R = 160;
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[340px]">
      <svg viewBox="-170 -170 340 340" className="h-full w-full">
        {[40, 80, 120, 160].map((r) => (
          <circle key={r} r={r} fill="none" stroke="rgba(255,255,255,0.06)" />
        ))}
        <line x1={-R} x2={R} y1={0} y2={0} stroke="rgba(255,255,255,0.05)" />
        <line y1={-R} y2={R} x1={0} x2={0} stroke="rgba(255,255,255,0.05)" />
        <g style={{ transformOrigin: "0 0", animation: "spin 6s linear infinite" }}>
          <path d={`M0 0 L${R} 0 A${R} ${R} 0 0 0 ${R * Math.cos(-0.6)} ${R * Math.sin(-0.6)} Z`} fill="url(#sweep)" />
        </g>
        <defs>
          <radialGradient id="sweep">
            <stop offset="0%" stopColor="#f5b83d" stopOpacity="0.0" />
            <stop offset="100%" stopColor="#f5b83d" stopOpacity="0.25" />
          </radialGradient>
        </defs>
        {items.map((n, i) => {
          const a = (i / items.length) * Math.PI * 2 - Math.PI / 2;
          const d = R - (n.momentum / 100) * (R - 18);
          const x = Math.cos(a) * d;
          const y = Math.sin(a) * d;
          const hot = n.change24 > 0;
          return (
            <g key={n.id}>
              <circle cx={x} cy={y} r={3 + Math.min(6, Math.log10(Math.max(n.marketCap, 1e6)) - 6)} fill={hot ? "#3ddc97" : "#ff5c7a"} opacity={0.85}>
                <title>{`${n.name} ${n.change24.toFixed(1)}%`}</title>
              </circle>
              {i < 6 && (
                <text x={x + 7} y={y + 3} fontSize="8" fill="rgba(255,255,255,0.6)" fontFamily="var(--font-mono)">
                  {n.name.length > 16 ? n.name.slice(0, 15) + "…" : n.name}
                </text>
              )}
            </g>
          );
        })}
        <circle r={3} fill="#f5b83d" />
      </svg>
      <style>{`@keyframes spin { from { transform: rotate(0deg) } to { transform: rotate(360deg) } }`}</style>
      <div className="absolute bottom-0 left-0 font-mono text-[9px] text-white/30">center = strongest momentum</div>
    </div>
  );
}
