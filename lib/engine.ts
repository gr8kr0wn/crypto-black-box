import {
  Candle,
  Pool,
  SOL_USDC_POOL,
  Trade,
  getPool,
  ohlcv,
  searchPools,
  tokenInfo,
  tokenPools,
  trades as getTrades,
  trendingPools,
} from "./cg";
import { align, corr, median, pct, returns } from "./stats";
import { Flag, Hypothesis, Report, TimelineEvent } from "./types";
import { usd, pctf } from "./format";
import { narrate } from "./ai";

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/** Resolve anything (pool address, mint, ticker, name) to the most liquid Solana pool. */
export async function resolvePool(input: string): Promise<Pool | null> {
  const q = input.trim().replace(/^\$/, "");
  if (!q) return null;
  if (BASE58.test(q)) {
    // Try as pool first, then as token mint.
    try {
      const p = await getPool(q);
      if (p && p.base) return p;
    } catch {}
    try {
      const pools = await tokenPools(q);
      if (pools.length) return pools.sort((a, b) => b.liquidity - a.liquidity)[0];
    } catch {}
    return null;
  }
  const found = (await searchPools(q)).filter((p) => p.base);
  if (!found.length) return null;
  const norm = (s?: string) => (s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const want = norm(q);
  // Copycat tokens share tickers, so real activity decides: liquidity + volume, with exact matches preferred.
  const weight = (p: Pool) => {
    const exact = norm(p.base!.symbol) === want || norm(p.base!.name) === want;
    return Math.log10(1 + p.liquidity) * 2 + Math.log10(1 + p.volume.h24) + (exact ? 3 : 0);
  };
  return found.sort((a, b) => weight(b) - weight(a))[0];
}

type Move = { i: number; j: number; pct: number; dir: "up" | "down" };

/** Largest trough→peak run-up and peak→trough drawdown; prefer the larger (log-scale), recency as tiebreak. */
function findMove(c: Candle[]): Move | null {
  if (c.length < 8) return null;
  let minI = 0,
    maxI = 0;
  let bestUp: Move = { i: 0, j: 0, pct: 0, dir: "up" };
  let bestDown: Move = { i: 0, j: 0, pct: 0, dir: "down" };
  for (let k = 1; k < c.length; k++) {
    if (c[k].l < c[minI].l) minI = k;
    if (c[k].h > c[maxI].h) maxI = k;
    const up = pct(c[minI].l, c[k].h);
    if (up > bestUp.pct) bestUp = { i: minI, j: k, pct: up, dir: "up" };
    const dn = pct(c[maxI].h, c[k].l);
    if (dn < bestDown.pct) bestDown = { i: maxI, j: k, pct: dn, dir: "down" };
  }
  const lu = Math.log(1 + bestUp.pct / 100);
  const ld = Math.abs(Math.log(1 + bestDown.pct / 100));
  if (lu === 0 && ld === 0) return null;
  if (Math.abs(lu - ld) < 0.05) return bestUp.j >= bestDown.j ? bestUp : bestDown;
  return lu > ld ? bestUp : bestDown;
}

function hoursBetween(a: number, b: number) {
  return Math.max(1, Math.round((b - a) / 3.6e6));
}

export async function investigate(input: string): Promise<Report> {
  const pool = await resolvePool(input);
  if (!pool || !pool.base) throw new Error(`Couldn't find a Solana pool for "${input}".`);

  const [candles, tradeList, info, sol, trending] = await Promise.all([
    ohlcv(pool.address, "hour", 1, 168),
    getTrades(pool.address).catch(() => [] as Trade[]),
    tokenInfo(pool.base.address),
    ohlcv(SOL_USDC_POOL, "hour", 1, 168).catch(() => [] as Candle[]),
    trendingPools("24h").catch(() => [] as Pool[]),
  ]);

  // Only the last 7 days count; sparse pools return gappy candles going much further back.
  const since = Date.now() - 7 * 24 * 3.6e6;
  const recent = candles.filter((c) => c.t >= since);
  if (recent.length >= 8) candles.splice(0, candles.length, ...recent);
  if (candles.length < 8 || pool.volume.h24 < 500)
    throw new Error(`$${pool.base.symbol} barely trades (about ${usd(pool.volume.h24)} in 24h), so there isn't enough activity to investigate.`);

  const move = findMove(candles)!;
  const start = candles[move.i];
  const end = candles[move.j];
  const last = candles[candles.length - 1];

  // ----- Volume baseline & spikes -----
  const preWindow = candles.slice(Math.max(0, move.i - 48), Math.max(1, move.i));
  const baseline = Math.max(median((preWindow.length >= 6 ? preWindow : candles).map((x) => x.v)), 50);
  const moveCandles = candles.slice(move.i, move.j + 1);
  const peakVolCandle = moveCandles.reduce((m, x) => (x.v > m.v ? x : m), moveCandles[0]);
  const volMultiple = peakVolCandle.v / baseline;

  const precursor = candles.slice(Math.max(0, move.i - 6), move.i);
  const precursorVolMultiple = precursor.length ? median(precursor.map((x) => x.v)) / baseline : 1;

  // Lead time: first hour (up to 24h before move start) where volume > 2.5× baseline
  let leadIdx: number | null = null;
  for (let k = Math.max(0, move.i - 24); k <= move.i; k++) {
    if (candles[k].v > baseline * 2.5) {
      leadIdx = k;
      break;
    }
  }
  const leadHours = leadIdx != null && leadIdx < move.i ? hoursBetween(candles[leadIdx].t, start.t) : null;

  // Ignition: first candle after trough with big body + volume
  let ignition: Candle | null = null;
  for (let k = move.i; k <= move.j; k++) {
    const body = pct(candles[k].o, candles[k].c);
    if (candles[k].v > baseline * 3 && (move.dir === "up" ? body > 3 : body < -3)) {
      ignition = candles[k];
      break;
    }
  }

  // Biggest single hour within the move
  let peakHour = moveCandles[0];
  for (const x of moveCandles) {
    const b = pct(x.o, x.c);
    if (move.dir === "up" ? b > pct(peakHour.o, peakHour.c) : b < pct(peakHour.o, peakHour.c)) peakHour = x;
  }

  // Breakout of prior range
  const prior = candles.slice(0, move.i);
  let breakout: Candle | null = null;
  if (prior.length >= 12 && move.dir === "up") {
    const priorHigh = Math.max(...prior.map((x) => x.h));
    breakout = moveCandles.find((x) => x.c > priorHigh) || null;
  }

  const extreme = move.dir === "up" ? end.h : end.l;
  const retrace = pct(extreme, last.c);

  // ----- Benchmark (SOL) -----
  const [ta, tb] = align(candles, sol);
  const corrWithSol = corr(returns(ta), returns(tb));
  const solAt = (t: number) => {
    let best: Candle | null = null;
    for (const s of sol) if (s.t <= t) best = s;
    return best?.c ?? 0;
  };
  const solChangeDuringMove = sol.length ? pct(solAt(start.t) || sol[0].c, solAt(end.t) || sol[sol.length - 1].c) : 0;

  // ----- Trades (last ~300 swaps) -----
  let buyShare24: number | null = null;
  let uniqueTraders: number | null = null;
  let topWalletShare: number | null = null;
  const whales: Trade[] = [];
  if (tradeList.length) {
    const buyVol = tradeList.filter((t) => t.kind === "buy").reduce((s, t) => s + t.usd, 0);
    const tot = tradeList.reduce((s, t) => s + t.usd, 0) || 1;
    buyShare24 = (buyVol / tot) * 100;
    const byWallet = new Map<string, number>();
    for (const t of tradeList) byWallet.set(t.from, (byWallet.get(t.from) || 0) + t.usd);
    uniqueTraders = byWallet.size;
    const top = [...byWallet.values()].sort((a, b) => b - a).slice(0, 5).reduce((s, x) => s + x, 0);
    topWalletShare = (top / tot) * 100;
    const thresh = Math.max(5000, tot * 0.04);
    whales.push(...tradeList.filter((t) => t.usd >= thresh).sort((a, b) => b.usd - a.usd).slice(0, 4));
  } else if (pool.tx24.buys + pool.tx24.sells > 0) {
    buyShare24 = (pool.tx24.buys / (pool.tx24.buys + pool.tx24.sells)) * 100;
    uniqueTraders = pool.tx24.buyers + pool.tx24.sellers || null;
  }

  if (uniqueTraders != null && uniqueTraders < 40) {
    // Too few recent swaps to say anything about who is trading; don't pretend otherwise.
    topWalletShare = null;
    buyShare24 = pool.tx24.buys + pool.tx24.sells > 0 ? (pool.tx24.buys / (pool.tx24.buys + pool.tx24.sells)) * 100 : null;
    uniqueTraders = pool.tx24.buyers + pool.tx24.sellers || uniqueTraders;
  }

  const volToLiquidity = pool.liquidity > 0 ? pool.volume.h24 / pool.liquidity : 0;
  const created = pool.createdAt ? new Date(pool.createdAt).getTime() : null;
  const ageH = created ? (Date.now() - created) / 3.6e6 : null;

  // ----- Timeline -----
  const tl: TimelineEvent[] = [];
  if (created && created >= candles[0].t - 3.6e6) {
    tl.push({ t: created, kind: "launch", title: "Pool launched", detail: `${pool.name} pool created on ${pool.dex || "a Solana DEX"}.`, severity: "signal" });
  }
  tl.push({
    t: preWindow.length ? preWindow[0].t : candles[0].t,
    kind: "baseline",
    title: "Quiet baseline",
    detail: `Typical hourly volume around ${usd(baseline)} before the move.`,
    severity: "info",
  });
  if (leadIdx != null && leadHours) {
    tl.push({
      t: candles[leadIdx].t,
      kind: "precursor",
      title: `Volume woke up ${leadHours}h early`,
      detail: `Hourly volume hit ${usd(candles[leadIdx].v)} (${(candles[leadIdx].v / baseline).toFixed(1)}× baseline) before price started trending.`,
      severity: "signal",
    });
  }
  tl.push({
    t: start.t,
    kind: "trough",
    title: move.dir === "up" ? "Move starts from the low" : "Decline starts from the high",
    detail: `Price ${move.dir === "up" ? "bottomed" : "topped"} near ${usd(move.dir === "up" ? start.l : start.h)}.`,
    severity: "info",
  });
  if (ignition && ignition.t !== start.t) {
    tl.push({
      t: ignition.t,
      kind: "ignition",
      title: "Ignition candle",
      detail: `${pctf(pct(ignition.o, ignition.c))} in one hour on ${usd(ignition.v)} volume (${(ignition.v / baseline).toFixed(1)}× baseline).`,
      severity: "alert",
    });
  }
  if (breakout) {
    tl.push({ t: breakout.t, kind: "breakout", title: "Broke the prior range", detail: `Closed above every high from the previous ${hoursBetween(candles[0].t, start.t)}h.`, severity: "signal" });
  }
  if (peakVolCandle && volMultiple >= 3 && peakVolCandle.t !== ignition?.t) {
    tl.push({ t: peakVolCandle.t, kind: "volume_spike", title: `Volume peak · ${volMultiple.toFixed(1)}× baseline`, detail: `${usd(peakVolCandle.v)} traded in a single hour.`, severity: "alert" });
  }
  if (peakHour && Math.abs(pct(peakHour.o, peakHour.c)) > 5 && peakHour.t !== ignition?.t) {
    tl.push({ t: peakHour.t, kind: "peak_hour", title: "Strongest hour", detail: `${pctf(pct(peakHour.o, peakHour.c))} in a single candle.`, severity: "signal" });
  }
  tl.push({
    t: end.t,
    kind: "peak",
    title: move.dir === "up" ? `Peak · ${pctf(move.pct, 0)}` : `Low · ${pctf(move.pct, 0)}`,
    detail: `${move.dir === "up" ? "Topped" : "Bottomed"} near ${usd(extreme)} after ${hoursBetween(start.t, end.t)}h. SOL moved ${pctf(solChangeDuringMove)} over the same window.`,
    severity: "alert",
  });
  for (const w of whales) {
    tl.push({ t: w.t, kind: "whale", title: `Large ${w.kind}`, detail: `${usd(w.usd)} ${w.kind} by ${w.from.slice(0, 4)}…${w.from.slice(-4)}.`, severity: w.kind === "buy" ? "signal" : "alert" });
  }
  if (move.j < candles.length - 1 && Math.abs(retrace) > 5) {
    tl.push({ t: last.t, kind: "retrace", title: move.dir === "up" ? `Gave back ${Math.abs(retrace).toFixed(0)}%` : `Bounced ${retrace.toFixed(0)}%`, detail: `Now ${usd(last.c)} vs the ${move.dir === "up" ? "peak" : "low"}.`, severity: "info" });
  }
  tl.push({ t: Date.now(), kind: "now", title: "Now", detail: `24h: ${pctf(pool.change.h24)} on ${usd(pool.volume.h24)} volume. Liquidity ${usd(pool.liquidity)}.`, severity: "info" });
  tl.sort((a, b) => a.t - b.t);

  // ----- Co-movers (other trending Solana pools moving in the same direction) -----
  const coMovers = trending
    .filter((p) => p.base && p.base.address !== pool.base!.address)
    .filter((p) => (move.dir === "up" ? p.change.h24 > 15 : p.change.h24 < -15))
    .sort((a, b) => Math.abs(b.change.h24) - Math.abs(a.change.h24))
    .slice(0, 6)
    .map((p) => ({ symbol: p.base!.symbol, name: p.base!.name, pool: p.address, change: p.change.h24 }));

  // ----- Hypotheses (possible explanations, scored on evidence) -----
  const hyp: Hypothesis[] = [];
  const add = (id: string, title: string, score: number, evidence: string[]) => {
    if (score <= 0.15) return;
    hyp.push({ id, title, score, confidence: score > 0.65 ? "high" : score > 0.4 ? "medium" : "low", evidence });
  };

  if (ageH != null && ageH < 96)
    add("launch", "New-listing momentum", ageH < 24 ? 0.85 : 0.6, [`Pool is only ${Math.round(ageH)}h old.`, "Early price discovery tends to be violent on thin order flow."]);

  if (leadHours || precursorVolMultiple > 1.8)
    add("volume_led", "Volume came before price", Math.min(0.9, 0.3 + (precursorVolMultiple - 1) * 0.2 + (leadHours ? 0.2 : 0)), [
      leadHours ? `Volume ran ${(candles[leadIdx!].v / baseline).toFixed(1)}× baseline ${leadHours}h before the price turned.` : `Volume in the 6h before the move was ${precursorVolMultiple.toFixed(1)}× baseline.`,
      "Activity built up before price reacted. That pattern often shows up when the move was coordinated or someone had early information.",
    ]);

  if (topWalletShare != null && topWalletShare > 35 && (uniqueTraders ?? 0) >= 40)
    add("concentrated", "A few wallets drove the flow", Math.min(0.9, (topWalletShare - 25) / 45), [`Top 5 wallets account for ${topWalletShare.toFixed(0)}% of recent swap volume.`]);

  if (buyShare24 != null && uniqueTraders != null && buyShare24 > 55 && uniqueTraders > 80 && (topWalletShare ?? 0) < 35)
    add("broad", "Broad buyer participation", Math.min(0.85, (buyShare24 - 50) / 25 + uniqueTraders / 1500), [`${buyShare24.toFixed(0)}% of recent volume was buys across ${uniqueTraders} wallets.`]);

  if (Math.abs(corrWithSol) > 0.5 && Math.abs(solChangeDuringMove) > 3 && Math.sign(solChangeDuringMove) === Math.sign(move.pct))
    add("beta", "Riding the broader Solana move", Math.min(0.85, Math.abs(corrWithSol) * 0.8 + Math.abs(solChangeDuringMove) / 40), [
      `Hourly returns correlate ${corrWithSol.toFixed(2)} with SOL.`,
      `SOL moved ${pctf(solChangeDuringMove)} during the same window.`,
    ]);
  else if (Math.abs(move.pct) > 20)
    add("idiosyncratic", "Token-specific catalyst (not market-wide)", Math.min(0.8, 0.35 + Math.abs(move.pct) / 300 - Math.abs(corrWithSol) * 0.3), [
      `Moved ${pctf(move.pct, 0)} while SOL moved ${pctf(solChangeDuringMove)}.`,
      `Correlation with SOL only ${corrWithSol.toFixed(2)}, so whatever moved this was specific to the token.`,
    ]);

  if (coMovers.length >= 3)
    add("rotation", "Part of a wider rotation", Math.min(0.8, 0.25 + coMovers.length * 0.09), [
      `${coMovers.length} other trending Solana tokens moved the same way in the last 24h: ${coMovers.slice(0, 4).map((c) => "$" + c.symbol).join(", ")}.`,
    ]);

  if (volToLiquidity > 5 || pool.liquidity < 75000)
    add("thin", "Thin liquidity amplified the move", Math.min(0.85, 0.3 + Math.min(volToLiquidity, 40) / 50 + (pool.liquidity < 75000 ? 0.2 : 0)), [
      `24h volume is ${volToLiquidity.toFixed(1)}× pool liquidity (${usd(pool.liquidity)}).`,
      "On a thin pool, modest buying moves price a lot.",
    ]);

  if (move.dir === "up" && retrace < -25 && (buyShare24 ?? 50) < 48)
    add("distribution", "Early holders are distributing", Math.min(0.85, Math.abs(retrace) / 80 + (50 - (buyShare24 ?? 50)) / 30), [
      `Price is ${Math.abs(retrace).toFixed(0)}% off the peak.`,
      buyShare24 != null ? `Sells now outweigh buys (${(100 - buyShare24).toFixed(0)}% of recent volume).` : "Selling has picked up since the peak.",
    ]);

  hyp.sort((a, b) => b.score - a.score);

  // ----- Flags -----
  const flags: Flag[] = [];
  if (info?.mintAuthority) flags.push({ title: "Mint authority active", detail: "More supply can still be minted.", level: "risk" });
  if (info?.freezeAuthority) flags.push({ title: "Freeze authority active", detail: "Token accounts can be frozen by an authority.", level: "risk" });
  if (info?.holders.top10 != null && info.holders.top10 > 50) flags.push({ title: "Concentrated holders", detail: `Top 10 holders own ${info.holders.top10.toFixed(0)}% of supply.`, level: "warn" });
  if (pool.liquidity < 50000) flags.push({ title: "Low liquidity", detail: `Only ${usd(pool.liquidity)} in the pool. Exits can slip hard.`, level: "warn" });
  if (ageH != null && ageH < 24) flags.push({ title: "Brand-new pool", detail: "Less than a day of history.", level: "warn" });

  const report: Omit<Report, "narrative"> = {
    v: 1,
    id: `${pool.base.symbol}-${Date.now().toString(36)}`,
    createdAt: Date.now(),
    network: "solana",
    token: {
      name: info?.name || pool.base.name,
      symbol: info?.symbol || pool.base.symbol,
      mint: pool.base.address,
      image: info?.image || pool.base.image || null,
      categories: info?.categories || [],
    },
    pool: {
      address: pool.address,
      name: pool.name,
      dex: pool.dex,
      createdAt: pool.createdAt,
      liquidity: pool.liquidity,
      fdv: pool.fdv,
      marketCap: pool.marketCap,
      priceUsd: pool.priceUsd,
    },
    move: {
      direction: move.dir,
      pct: move.pct,
      startT: start.t,
      endT: end.t,
      hours: hoursBetween(start.t, end.t),
      fromPrice: move.dir === "up" ? start.l : start.h,
      toPrice: extreme,
      retraceFromExtremePct: retrace,
    },
    metrics: {
      change24: pool.change.h24,
      volume24: pool.volume.h24,
      baselineHourlyVol: baseline,
      peakHourlyVol: peakVolCandle.v,
      volMultiple,
      precursorVolMultiple,
      leadHours,
      solChangeDuringMove,
      corrWithSol,
      buyShare24,
      uniqueTraders,
      topWalletShare,
      volToLiquidity,
      holders: info?.holders.count ?? null,
      top10Pct: info?.holders.top10 ?? null,
    },
    timeline: tl,
    hypotheses: hyp.slice(0, 5),
    flags,
    coMovers,
    series: candles.map((x) => ({ t: x.t, c: x.c, v: x.v })),
    sol: sol.map((x) => ({ t: x.t, c: x.c })),
    disclaimer:
      "These explanations are possible, not proven. They come from public market data (CoinGecko) and don't include news or social activity. This is not financial advice and not a prediction.",
  };

  const narrative = await narrate(report);
  return { ...report, narrative };
}
