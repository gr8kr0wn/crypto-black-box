import Link from "next/link";
import { global, isPricedIn, trendingPools, trendingSearch, Pool } from "@/lib/cg";
import { narrativeRadar } from "@/lib/radar";
import { pctf, usd, ago } from "@/lib/format";
import { ErrorBox, InvestigateLink, PageHead, TokenIcon } from "@/components/ui";
import AskBar from "@/components/AskBar";
import { CgBadge } from "@/components/Attribution";
import Retrying from "@/components/Retrying";

export const revalidate = 60;

function anomaly(p: Pool) {
  const accel = p.volume.h24 > 0 ? (p.volume.h1 * 24) / p.volume.h24 : 0;
  const thin = p.liquidity > 0 ? Math.min(p.volume.h24 / p.liquidity, 30) : 0;
  return Math.abs(p.change.h1) * 1.5 + Math.abs(p.change.h6) * 0.6 + Math.abs(p.change.h24) * 0.25 + accel * 12 + thin;
}

async function safe<T>(p: Promise<T>): Promise<T | null> {
  try {
    return await p;
  } catch {
    return null;
  }
}

export default async function Overview() {
  const [g, pools, radar, trend] = await Promise.all([safe(global()), safe(trendingPools("24h")), safe(narrativeRadar()), safe(trendingSearch())]);
  const feed = (pools || []).filter((p) => p.base && !isPricedIn(p.base.address)).map((p) => ({ p, score: anomaly(p) })).sort((a, b) => b.score - a.score).slice(0, 12);

  return (
    <>
      <section className="panel grid-bg relative mb-6 overflow-hidden p-6 sm:p-10">
        <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-signal/10 blur-3xl" />
        <div className="label text-signal/80">The Crypto Black Box</div>
        <h1 className="mt-2 max-w-3xl text-3xl font-semibold leading-tight text-white sm:text-5xl">
          Don&apos;t just watch the market.
          <br />
          <span className="text-white/50">Understand what&apos;s moving it.</span>
        </h1>
        <p className="mt-4 max-w-2xl text-white/55">
          Every pump has a history. The Black Box rebuilds the story behind Solana market moves from onchain trading data: what changed first, who showed up, what moved with it, and what it might mean.
        </p>
        <div className="mt-6 max-w-2xl">
          <AskBar placeholder='Try "$BONK", a token mint, or "why did WIF move?"' />
        </div>
      </section>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Total crypto market cap" value={g ? usd(g.marketCap) : "—"} sub={g ? pctf(g.change24) + " 24h" : ""} tone={g && g.change24 >= 0 ? "up" : "down"} />
        <Kpi label="24h volume" value={g ? usd(g.volume) : "—"} />
        <Kpi label="BTC dominance" value={g ? `${g.btcDom.toFixed(1)}%` : "—"} sub={g ? `ETH ${g.ethDom.toFixed(1)}%` : ""} />
        <Kpi label="Hottest narrative" value={radar?.[0]?.name ?? "—"} sub={radar?.[0] ? pctf(radar[0].change24) + " 24h" : ""} tone="up" small />
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <section className="panel xl:col-span-2">
          <div className="panel-head">
            <span>Anomaly feed · Solana</span>
            <CgBadge />
          </div>
          {!pools && <div className="px-5 pb-5"><Retrying /></div>}
          <ul className="divide-y divide-white/[0.05]">
            {feed.map(({ p, score }) => (
              <li key={p.address} className="flex items-center gap-3 px-5 py-3">
                <TokenIcon src={p.base!.image} sym={p.base!.symbol} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="shrink-0 whitespace-nowrap font-medium text-white">${p.base!.symbol}</span>
                    <span className="truncate text-xs text-white/35">{p.base!.name}</span>
                  </div>
                  <div className="font-mono text-[11px] text-white/35">
                    vol {usd(p.volume.h24)} · liq {usd(p.liquidity)} · {p.dex} · {ago(p.createdAt)}
                  </div>
                </div>
                <div className="hidden w-40 sm:block">
                  <div className="h-1 rounded bg-white/5">
                    <div className="h-1 rounded bg-gradient-to-r from-signal/50 to-signal" style={{ width: `${Math.min(100, score)}%` }} />
                  </div>
                  <div className="mt-1 font-mono text-[10px] text-white/30">anomaly {Math.round(Math.min(100, score))}</div>
                </div>
                <div className="w-20 text-right font-mono text-sm">
                  <div className={p.change.h24 >= 0 ? "up" : "down"}>{pctf(p.change.h24, 0)}</div>
                  <div className={`text-[10px] ${p.change.h1 >= 0 ? "up" : "down"} opacity-70`}>1h {pctf(p.change.h1, 0)}</div>
                </div>
                <InvestigateLink q={p.address} className="hidden md:inline-block" />
                <Link href={`/investigate/${p.address}`} className="text-signal md:hidden">→</Link>
              </li>
            ))}
          </ul>
        </section>

        <div className="min-w-0 space-y-5">
          <section className="panel">
            <div className="panel-head">
              <span>Narrative radar</span>
              <span className="flex items-center gap-3">
                <CgBadge />
                <Link href="/radar" className="normal-case tracking-normal text-signal/80 hover:text-signal">
                  open →
                </Link>
              </span>
            </div>
            <ul className="space-y-3 px-5 pb-5">
              {(radar || []).slice(0, 7).map((n) => (
                <li key={n.id}>
                  <div className="flex items-center justify-between text-sm">
                    <span className="truncate text-white/85">{n.name}</span>
                    <span className={`font-mono text-xs ${n.change24 >= 0 ? "up" : "down"}`}>{pctf(n.change24)}</span>
                  </div>
                  <div className="mt-1 h-1 rounded bg-white/5">
                    <div className="h-1 rounded bg-signal/80" style={{ width: `${n.momentum}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </section>
          <section className="panel">
            <div className="panel-head"><span>Attention · most searched</span><CgBadge /></div>
            <div className="flex flex-wrap gap-2 px-5 pb-5">
              {(trend?.coins || []).slice(0, 12).map((c) => (
                <span key={c.id} className="chip gap-1.5 py-1 text-white/70">
                  <TokenIcon src={c.thumb} sym={c.symbol} size={14} /> {c.symbol}
                  <span className={c.change24 >= 0 ? "up" : "down"}>{pctf(c.change24, 0)}</span>
                </span>
              ))}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}

function Kpi({ label, value, sub, tone, small }: { label: string; value: string; sub?: string; tone?: "up" | "down"; small?: boolean }) {
  return (
    <div className="panel p-4">
      <div className="label">{label}</div>
      <div className={`mt-1 truncate font-mono ${small ? "text-base" : "text-xl"} text-white`}>{value}</div>
      {sub && <div className={`font-mono text-xs ${tone ?? "text-white/40"}`}>{sub}</div>}
    </div>
  );
}
