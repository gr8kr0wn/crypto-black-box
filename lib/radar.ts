import { Category, Pool, categories, trendingPools, trendingSearch, ohlcv, SOL_USDC_POOL } from "./cg";
import { corr, returns, align } from "./stats";

export type Narrative = Category & {
  momentum: number; // 0..100
  turnover: number; // volume / mcap
  trendingBoost: boolean;
  solana: boolean;
};

const SOLANA_HINT = /solana|sol\b|pump|raydium|jupiter|bonk|meteora/i;

// Categories that are plumbing, not narratives: stablecoins, wrapped/bridged copies, exchange
// launch programmes and VC portfolios. They dominate raw rankings but say nothing about rotation.
const NOT_A_NARRATIVE =
  /stablecoin|stable coin|backed|pegged|\busd|\beur\b|fiat|bridged|wrapped|liquid staking|restaking token|tokenized (gold|treasur|commodit)|launchpool|launchpad|megadrop|hodler|airdrop|tge|alpha|portfolio|holdings|\blabs\b|ventures|capital|ecosystem|index|chain ecosystem|exchange-based|centralized exchange|yield-bearing|synthetic|derivatives|mev|bitcoin fork|proof of/i;

export async function narrativeRadar(): Promise<Narrative[]> {
  const [cats, trend] = await Promise.all([categories(), trendingSearch().catch(() => ({ coins: [], categories: [] }))]);
  const trendingNames = new Set(trend.categories.map((c) => c.name.toLowerCase()));
  const seen = new Set<string>();
  const usable = cats.filter((c) => {
    if (c.marketCap < 30e6 || c.volume24 < 1e6) return false;
    const solana = SOLANA_HINT.test(c.name) || SOLANA_HINT.test(c.id);
    if (NOT_A_NARRATIVE.test(c.name) && !solana) return false;
    const key = c.name.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 14);
    if (c.volume24 / c.marketCap > 2 && !solana) return false;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const out = usable.map((c) => {
    const turnover = c.marketCap > 0 ? c.volume24 / c.marketCap : 0;
    const trendingBoost = trendingNames.has(c.name.toLowerCase());
    // Turnover saturates (log) so wash-traded or tiny sectors can't dominate.
    const m = Math.tanh(c.change24 / 12) * 60 + Math.min(Math.log10(1 + turnover * 10) * 14, 20) + (trendingBoost ? 12 : 0);
    return {
      ...c,
      turnover,
      trendingBoost,
      solana: SOLANA_HINT.test(c.name) || SOLANA_HINT.test(c.id),
      momentum: Math.max(0, Math.min(100, Math.round(50 + m / 1.8))),
    };
  });
  return out.sort((a, b) => b.momentum - a.momentum || b.change24 - a.change24);
}

export type Node = { id: string; symbol: string; name: string; change24: number; volume24: number; image?: string | null };
export type Edge = { a: string; b: string; r: number };

/** Correlation network across the hottest Solana pools (hourly returns, last 72h). */
export async function relationshipGraph(limit = 10): Promise<{ nodes: Node[]; edges: Edge[]; matrix: number[][] }> {
  const pools = (await trendingPools("24h")).filter((p) => p.base).slice(0, limit);
  const series: { pool: Pool; c: { t: number; c: number }[] }[] = [];
  // Small concurrency to respect Demo rate limits.
  const queue = [...pools];
  const workers = Array.from({ length: 1 }, async () => {
    while (queue.length) {
      const p = queue.shift()!;
      try {
        const c = await ohlcv(p.address, "hour", 1, 72);
        series.push({ pool: p, c });
        await new Promise((r) => setTimeout(r, 350));
      } catch {}
    }
  });
  let sol: { t: number; c: number }[] = [];
  await Promise.all([...workers, ohlcv(SOL_USDC_POOL, "hour", 1, 72).then((x) => (sol = x)).catch(() => {})]);

  const ordered = pools.map((p) => series.find((s) => s.pool.address === p.address)).filter(Boolean) as typeof series;
  const nodes: Node[] = ordered.map((s) => ({
    id: s.pool.address,
    symbol: s.pool.base!.symbol,
    name: s.pool.base!.name,
    change24: s.pool.change.h24,
    volume24: s.pool.volume.h24,
    image: s.pool.base!.image,
  }));
  if (sol.length) nodes.push({ id: "SOL", symbol: "SOL", name: "Solana", change24: sol.length > 24 ? ((sol[sol.length - 1].c / sol[sol.length - 25].c) - 1) * 100 : 0, volume24: 0 });
  const all = [...ordered.map((s) => s.c), ...(sol.length ? [sol] : [])];
  const n = all.length;
  const matrix: number[][] = Array.from({ length: n }, () => Array(n).fill(0));
  const edges: Edge[] = [];
  for (let i = 0; i < n; i++) {
    matrix[i][i] = 1;
    for (let j = i + 1; j < n; j++) {
      const [a, b] = align(all[i], all[j]);
      const r = corr(returns(a), returns(b));
      matrix[i][j] = matrix[j][i] = r;
      if (Math.abs(r) >= 0.35) edges.push({ a: nodes[i].id, b: nodes[j].id, r });
    }
  }
  return { nodes, edges, matrix };
}
