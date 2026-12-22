import { CGError, Candle, Pool, SOL_MINT, Trade, getPool, isPricedIn, ohlcv, orient, searchPools, subjectSide, tokenInfo, tokenPools, trades as getTrades } from "./cg";
import { yardstick } from "./basket";
import {
  HOUR,
  Move,
  RULES,
  biggestSwing,
  changeOver,
  checkDepth,
  checkMarket,
  checkNewPool,
  checkVolumeFirst,
  checkWallets,
  observations,
  priceAt,
  sortChecks,
  swapSample,
  unusual,
} from "./checks";
import { median, pct } from "./stats";
import { Flag, Report, TimelineEvent } from "./types";
import { hrs, MIN_TYPICAL_USD, pctf, times, typicalUsd, usd } from "./format";
import { narrate } from "./ai";

// ---------- Which token? ----------

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const norm = (s?: string) => (s || "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const isMissing = (e: unknown) => e instanceof CGError && e.status === 404;

// Anyone can launch a fake "RENDER" and make its pool look like it holds billions. What they can't fake cheaply is
// people: real tokens have hundreds of wallets trading them in a day, and the fakes we checked had four to six.
const wallets = (p: Pool) => p.tx24.buyers + p.tx24.sellers;

/** The pool to study for one token. Liquidity only counts as far as the day's trading backs it up. */
const quality = (p: Pool) => Math.log10(1 + wallets(p)) + Math.log10(1 + p.volume.h24) + Math.log10(1 + Math.min(p.liquidity, 20 * p.volume.h24));
const mainPool = (pools: Pool[]): Pool | null => [...pools].sort((a, b) => quality(b) - quality(a))[0] ?? null;

/** The token most people are trading, with a head start for tokens CoinGecko lists. */
function mostTraded(pools: Pool[]): Pool | null {
  const byToken = new Map<string, Pool[]>();
  for (const p of pools) byToken.set(p.base!.address, [...(byToken.get(p.base!.address) ?? []), p]);
  const crowd = (ps: Pool[]) => ps.reduce((s, p) => s + wallets(p), 0) * (ps[0].base!.coingeckoId ? 3 : 1);
  const best = [...byToken.values()].sort((a, b) => crowd(b) - crowd(a))[0];
  return best ? mainPool(best) : null;
}

/**
 * Turns a mint, pool address, ticker or name into the pool to study. In the result, `pool.base` is always the
 * token that was asked for, even when it's the second token in that pool.
 */
export async function resolvePool(input: string): Promise<{ pool: Pool; exact: boolean } | null> {
  const q = input.trim().replace(/^\$/, "");
  if (!q) return null;

  if (BASE58.test(q)) {
    try {
      const p = subjectSide(await getPool(q));
      if (p.base) return { pool: p, exact: true };
    } catch (e) {
      if (!isMissing(e)) throw e; // Not a pool address. Anything else, like a rate limit, should say so.
    }
    try {
      const pool = mainPool((await tokenPools(q)).map((p) => orient(p, q)).filter((p) => p.base?.address === q));
      return pool && { pool, exact: true };
    } catch (e) {
      if (isMissing(e)) return null;
      throw e;
    }
  }

  const found = (await searchPools(q)).filter((p) => p.base);
  const want = norm(q);
  const bothSides = found.flatMap((p) => (p.quote ? [p, orient(p, p.quote.address)] : [p]));
  const named = mostTraded(bothSides.filter((p) => norm(p.base!.symbol) === want || norm(p.base!.name) === want));
  if (named) return { pool: named, exact: true };
  const near = mostTraded(found.map(subjectSide));
  return near && { pool: near, exact: false };
}

// ---------- The case file ----------

/** How far back a move can start. We load twice this much, so there's something to compare it with. */
const LOOKBACK_H = 7 * 24;

const sum = (xs: Candle[]) => xs.reduce((s, x) => s + x.v, 0);
const body = (c: Candle) => pct(c.o, c.c);

export async function investigate(input: string): Promise<Report> {
  const found = await resolvePool(input);
  if (!found?.pool.base) throw new Error(`Couldn't find a Solana pool for "${input}".`);
  const { pool } = found;
  const token = pool.base!;
  const now = Date.now();

  const [raw, tradeList, info, { sol, peers }] = await Promise.all([
    ohlcv(pool.address, "hour", 1, LOOKBACK_H * 2, token.address),
    getTrades(pool.address, token.address).catch(() => [] as Trade[]),
    tokenInfo(token.address),
    yardstick(token.address),
  ]);
  const symbol = info?.symbol || token.symbol;

  // The move comes from the last 7 days. The week before that only shows what normal looks like.
  const priced = raw.filter((c) => c.o > 0 && c.c > 0);
  const weekStart = now - (LOOKBACK_H + 1) * HOUR;
  const candles = priced.filter((c) => c.t >= weekStart);
  if (pool.volume.h24 < 500) throw new Error(`$${symbol} barely trades (about ${usd(pool.volume.h24)} in 24h), so there isn't enough activity to investigate.`);
  if (candles.length < 4) throw new Error(`$${symbol} doesn't have enough history yet. Try again once it has traded for a few hours.`);

  // ----- The move: the biggest run-up or drop between hourly closes -----
  const created = pool.createdAt ? new Date(pool.createdAt).getTime() : null;
  // Candles start on the hour. A pool's first one can start before the pool did, and nothing happened before it opened.
  const notBeforeOpening = (t: number) => (created && t < created && created - t < HOUR ? created : t);
  const obs = observations(candles, now);
  obs[0] = { ...obs[0], t: notBeforeOpening(obs[0].t) };
  const swing = biggestSwing(obs);
  if (!swing || Math.abs(swing.pct) < RULES.minMovePct) {
    const size = Math.abs(swing?.pct ?? 0);
    throw new Error(`$${symbol} barely moved in the last 7 days. Its biggest swing was ${size < 0.1 ? "under 0.1" : size.toFixed(1)}%, so there's nothing to investigate.`);
  }
  const { i, j, up } = swing;
  const from = obs[i].p;
  const to = obs[j].p;
  const latest = obs[obs.length - 1].p;
  const move: Move = { startT: obs[i].t, endT: obs[j].t, pct: swing.pct, up };
  const hours = Math.max(1, Math.round((move.endT - move.startT) / HOUR));
  const before = [...priced.filter((c) => c.t < weekStart), ...candles.slice(0, i)];
  const during = candles.slice(i, j);
  const retrace = pct(to, latest);

  // ----- Volume -----
  const hasBefore = before.length >= 6;
  const quiet = hasBefore ? before.slice(-48) : candles.length - during.length >= 6 ? [...before, ...candles.slice(j)] : candles;
  const baseline = Math.max(median(quiet.map((c) => c.v)), MIN_TYPICAL_USD);
  const peakVol = during.reduce((m, c) => (c.v > m.v ? c : m), during[0]);
  const volMultiple = peakVol.v / baseline;
  const ahead = (c: Candle) => (up ? body(c) : -body(c));
  const ignition = during.find((c) => c.v > baseline * 3 && ahead(c) > 3) ?? null;
  const bigHour = during.reduce((m, c) => (ahead(c) > ahead(m) ? c : m), during[0]);
  const range = before.slice(-LOOKBACK_H);
  const edge = up ? Math.max(...range.map((c) => c.h)) : Math.min(...range.map((c) => c.l));
  const breakout = range.length >= 12 ? during.find((c) => (up ? c.c > edge : c.c < edge)) ?? null : null;

  // ----- The five checks -----
  const isSol = token.address === SOL_MINT;
  const market = checkMarket(move, obs, sol, peers, isSol);
  // The pool's price in its own money: SOL for a SOL pool, dollars otherwise.
  const inPoolMoney = (p: number, t: number) => (pool.quote?.address === SOL_MINT ? p / (priceAt(sol, t) ?? NaN) : p);
  const volumeFirst = checkVolumeFirst(move, before);
  const { hypotheses, ruledOut, unchecked } = sortChecks([
    market,
    checkWallets(move, tradeList, sum(during), now),
    checkDepth(move, {
      dex: pool.dex,
      liquidity: pool.liquidity,
      pricedInMoney: isPricedIn(pool.quote?.address),
      from: inPoolMoney(from, move.startT),
      to: inPoolMoney(to, move.endT),
      now: inPoolMoney(pool.priceUsd || latest, now),
    }),
    checkNewPool(move, created),
    volumeFirst,
  ]);

  // ----- Timeline -----
  const tl: TimelineEvent[] = [];
  if (created && created >= priced[0].t - HOUR)
    tl.push({ t: created, kind: "launch", title: "Pool opened", detail: `${pool.name} opened on ${pool.dex || "a Solana DEX"}.`, severity: "signal" });
  if (hasBefore)
    tl.push({ t: before[Math.max(0, before.length - 48)].t, kind: "baseline", title: "Before the move", detail: `A typical hour saw ${typicalUsd(baseline)} traded.`, severity: "info" });
  if (volumeFirst.fits)
    tl.push({ t: before[before.length - RULES.volumeFirst.hours].t, kind: "precursor", title: "Volume rose first", detail: `${times(volumeFirst.multiple!)} a typical ${RULES.volumeFirst.hours} hours, while the price held still.`, severity: "signal" });
  tl.push({ t: move.startT, kind: "trough", title: up ? "The move starts from the low" : "The drop starts from the high", detail: `Price near ${usd(from)}.`, severity: "info" });
  if (ignition)
    tl.push({ t: ignition.t, kind: "ignition", title: "First big hour", detail: `${pctf(body(ignition))} on ${usd(ignition.v)} of volume${hasBefore ? `, ${times(ignition.v / baseline)} a typical hour` : ""}.`, severity: "alert" });
  if (breakout)
    tl.push({ t: breakout.t, kind: "breakout", title: up ? "Broke above its earlier range" : "Broke below its earlier range", detail: `Closed ${up ? "above every high" : "below every low"} of the ${hrs((move.startT - range[0].t) / HOUR)} before.`, severity: "signal" });
  if (volMultiple >= 3 && peakVol.t !== ignition?.t)
    tl.push({ t: peakVol.t, kind: "volume_spike", title: hasBefore ? `Busiest hour, ${times(volMultiple)} typical` : "Busiest hour", detail: `${usd(peakVol.v)} traded in one hour.`, severity: "alert" });
  if (ahead(bigHour) > 5 && bigHour.t !== ignition?.t)
    tl.push({ t: bigHour.t, kind: "peak_hour", title: up ? "Biggest hourly gain" : "Biggest hourly drop", detail: `${pctf(body(bigHour))} in one hour.`, severity: "signal" });
  tl.push({
    t: move.endT,
    kind: "peak",
    title: `${up ? "Peak" : "Low"}, ${pctf(move.pct, 0)}`,
    detail: `Price near ${usd(to)} after ${hours}h.${market.solPct == null || isSol ? "" : ` SOL moved ${pctf(market.solPct)} in the same hours.`}`,
    severity: "alert",
  });
  const swapTotal = tradeList.reduce((s, t) => s + t.usd, 0);
  const large = tradeList.filter((t) => t.usd >= Math.max(5000, swapTotal * 0.04)).sort((a, b) => b.usd - a.usd).slice(0, 4);
  for (const w of large)
    tl.push({ t: w.t, kind: "whale", title: `Large ${w.kind}`, detail: `${usd(w.usd)} by ${w.from.slice(0, 4)}…${w.from.slice(-4)}.`, severity: w.kind === "buy" ? "signal" : "alert" });
  if (j < obs.length - 1 && Math.abs(retrace) > 5)
    tl.push({ t: obs[obs.length - 1].t, kind: "retrace", title: up ? `Gave back ${Math.abs(retrace).toFixed(0)}%` : `Bounced ${retrace.toFixed(0)}%`, detail: `Now ${usd(latest)}, against ${usd(to)} at the ${up ? "peak" : "low"}.`, severity: "info" });
  const dayAgo = priceAt(obs, now - 24 * HOUR) ?? obs[0].p;
  const change24 = pct(dayAgo, latest);
  tl.push({ t: now, kind: "now", title: "Now", detail: `${pctf(change24)} in 24h on ${usd(pool.volume.h24)} of volume. ${usd(pool.liquidity)} of liquidity.`, severity: "info" });
  for (const e of tl) e.t = notBeforeOpening(e.t);
  tl.sort((a, b) => a.t - b.t);

  // ----- Flags -----
  const ageH = created ? (now - created) / HOUR : null;
  const flags: Flag[] = [];
  if (info?.mintAuthority) flags.push({ title: "Mint authority active", detail: "More supply can still be minted.", level: "risk" });
  if (info?.freezeAuthority) flags.push({ title: "Freeze authority active", detail: "Token accounts can be frozen by an authority.", level: "risk" });
  if (info?.holders.top10 != null && info.holders.top10 > 50) flags.push({ title: "Concentrated holders", detail: `Top 10 holders own ${info.holders.top10.toFixed(0)}% of supply.`, level: "warn" });
  if (pool.liquidity < 50000) flags.push({ title: "Low liquidity", detail: `Only ${usd(pool.liquidity)} in the pool. Exits can slip hard.`, level: "warn" });
  if (ageH != null && ageH < 24) flags.push({ title: "Brand-new pool", detail: "Less than a day of history.", level: "warn" });

  const swapsToday = pool.tx24.buys + pool.tx24.sells;
  const report: Omit<Report, "narrative"> = {
    v: 2,
    id: `${symbol}-${now.toString(36)}`,
    createdAt: now,
    network: "solana",
    ...(found.exact ? {} : { closestTo: input.trim() }),
    token: {
      name: info?.name || token.name,
      symbol,
      mint: token.address,
      image: info?.image || token.image || null,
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
      priceUsd: latest,
    },
    move: { direction: up ? "up" : "down", pct: move.pct, startT: move.startT, endT: move.endT, hours, fromPrice: from, toPrice: to, retraceFromExtremePct: retrace },
    metrics: {
      change24,
      volume24: pool.volume.h24,
      baselineHourlyVol: baseline,
      hasBefore,
      peakHourlyVol: peakVol.v,
      volMultiple,
      solChangeDuringMove: market.solPct,
      peerChangeDuringMove: market.peerPct,
      volBeforeMultiple: volumeFirst.multiple,
      buyShare24: swapsToday ? (pool.tx24.buys / swapsToday) * 100 : null,
      buyers24: pool.tx24.buyers || null,
      sellers24: pool.tx24.sellers || null,
      swaps: swapSample(tradeList),
      volToLiquidity: pool.liquidity > 0 ? pool.volume.h24 / pool.liquidity : 0,
      holders: info?.holders.count ?? null,
      top10Pct: info?.holders.top10 ?? null,
    },
    timeline: tl,
    hypotheses,
    ruledOut,
    unchecked,
    unusual: unusual(move.pct, peers.map((p) => ({ ...p, obs: p.obs.filter((o) => o.t >= weekStart) }))),
    peers: peers
      .map((p) => ({ symbol: p.symbol, mint: p.mint, change: changeOver(p.obs, move.startT, move.endT) }))
      .filter((p): p is { symbol: string; mint: string; change: number } => p.change != null),
    flags,
    series: candles.map((c) => ({ t: Math.min(c.t + HOUR, now), c: c.c, v: c.v })),
    disclaimer:
      "These explanations are possible, not proven. They come from public market data (CoinGecko) and don't include news or social activity. This is not financial advice and not a prediction.",
  };

  const narrative = await narrate(report);
  return { ...report, narrative };
}
