import { isPricedIn, trendingPools } from "@/lib/cg";
import { pctf, usd } from "@/lib/format";
import { PageHead, TokenIcon } from "@/components/ui";
import AskBar from "@/components/AskBar";
import Link from "next/link";
import { CgBadge } from "@/components/Attribution";

export const revalidate = 120;

export default async function InvestigatePage() {
  let pools: Awaited<ReturnType<typeof trendingPools>> = [];
  try {
    pools = (await trendingPools("24h")).filter((p) => p.base && !isPricedIn(p.base.address));
  } catch {}
  const big = [...pools].sort((a, b) => Math.abs(b.change.h24) - Math.abs(a.change.h24)).slice(0, 9);
  return (
    <>
      <PageHead
        kicker="Investigations"
        title="Reconstruct a market event"
        sub="Give it any Solana token: a ticker, a mint or a pool. The Black Box finds the biggest move in the last 7 days and rebuilds what happened before, during and after."
      />
      <div className="mb-8 max-w-2xl">
        <AskBar placeholder="$WIF, BONK, or paste a token mint / pool address" />
      </div>
      <div className="mb-3 flex items-center justify-between"><div className="label">Open cases: today&apos;s biggest movers</div><CgBadge /></div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {big.map((p) => (
          <Link key={p.address} href={`/investigate/${p.address}`} className="panel group flex items-center gap-3 p-4 hover:border-signal/30">
            <TokenIcon src={p.base!.image} sym={p.base!.symbol} size={36} />
            <div className="min-w-0 flex-1">
              <div className="shrink-0 whitespace-nowrap font-medium text-white">${p.base!.symbol}</div>
              <div className="font-mono text-[11px] text-white/35">
                vol {usd(p.volume.h24)} · liq {usd(p.liquidity)}
              </div>
            </div>
            <div className="text-right">
              <div className={`font-mono ${p.change.h24 >= 0 ? "up" : "down"}`}>{pctf(p.change.h24, 0)}</div>
              <div className="font-mono text-[10px] text-signal opacity-0 transition group-hover:opacity-100">open case →</div>
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}
