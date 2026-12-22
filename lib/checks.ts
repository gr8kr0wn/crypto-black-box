// The five checks behind every case file. Each one is a plain function of prices, volumes and swaps, looks at
// the same hours as the move, and can come back "fits", "ruled out" or "couldn't check".
// Nothing here touches the network, so tests/checks.test.ts can run all of it.

import type { Candle, Trade } from "./cg";
import type { CheckNote, Hypothesis } from "./types";
import { corr, median, stdev } from "./stats";
import { hrs, MIN_TYPICAL_USD, pctf, roughUsd, typicalUsd, usd } from "./format";

export const HOUR = 3.6e6;

/** A price seen at a moment. */
export type Obs = { t: number; p: number };
export type Swing = { i: number; j: number; pct: number; up: boolean };
export type Peer = { symbol: string; mint: string; obs: Obs[] };
export type Move = { startT: number; endT: number; pct: number; up: boolean };

/** Every threshold in one place. The README lists them. */
export const RULES = {
  /** Below this, there's no move to explain. */
  minMovePct: 5,
  market: { strong: 0.6, partial: 0.25, minCorr: 0.4, minHours: 48, minPeers: 6, samePeers: 0.6 },
  wallets: { strong: 0.8, partial: 0.6, minCoverage: 0.5, minSwaps: 50 },
  depth: { strongImpact: 5, partialImpact: 1 },
  newPool: { strongHours: 12, partialHours: 48 },
  volumeFirst: { hours: 6, minWindows: 18, strong: 3, partial: 2, strongRare: 0.05, partialRare: 0.1 },
};

export type Check = ({ fits: true } & Hypothesis) | ({ fits: false | null } & CheckNote);

const ln = (a: number, b: number) => (a > 0 && b > 0 ? Math.log(b / a) : 0);
const toPct = (l: number) => (Math.exp(l) - 1) * 100;

// ---------- Prices ----------

/** Hourly candles as prices seen at a moment: the first open, then each close. One odd trade inside an hour can't stretch the move. */
export function observations(c: Candle[], now = Date.now()): Obs[] {
  if (!c.length) return [];
  return [{ t: c[0].t, p: c[0].o }, ...c.map((x) => ({ t: Math.min(x.t + HOUR, now), p: x.c }))];
}

/** The biggest run-up or drop, whichever is larger. When they're close, the later one. */
export function biggestSwing(o: Obs[]): Swing | null {
  if (o.length < 3) return null;
  let lo = 0,
    hi = 0;
  let up = { i: 0, j: 0, l: 0 };
  let down = { i: 0, j: 0, l: 0 };
  for (let k = 1; k < o.length; k++) {
    if (o[k].p < o[lo].p) lo = k;
    if (o[k].p > o[hi].p) hi = k;
    const u = ln(o[lo].p, o[k].p);
    if (u > up.l) up = { i: lo, j: k, l: u };
    const d = ln(o[k].p, o[hi].p);
    if (d > down.l) down = { i: hi, j: k, l: d };
  }
  if (!up.l && !down.l) return null;
  const rise = Math.abs(up.l - down.l) < 0.05 ? up.j >= down.j : up.l > down.l;
  const m = rise ? up : down;
  return { i: m.i, j: m.j, pct: toPct(rise ? m.l : -m.l), up: rise };
}

/** The last price at or before t. Null if there's nothing within two hours. */
export function priceAt(o: Obs[], t: number): number | null {
  let best: Obs | null = null;
  for (const x of o) if (x.t <= t + 5 * 60_000) best = x;
  return best && t - best.t <= 2 * HOUR ? best.p : null;
}

export function changeOver(o: Obs[], from: number, to: number): number | null {
  const a = priceAt(o, from);
  const b = priceAt(o, to);
  return a && b ? (b / a - 1) * 100 : null;
}

/** How many of the yardstick tokens had a smaller biggest swing over the same week. */
export function unusual(pct: number, peers: Peer[]): { bigger: number; of: number } | null {
  const swings = peers.map((p) => biggestSwing(p.obs)).filter((s): s is Swing => !!s);
  if (swings.length < RULES.market.minPeers) return null;
  const size = (x: number) => Math.abs(Math.log(1 + x / 100));
  return { bigger: swings.filter((s) => size(s.pct) < size(pct)).length, of: swings.length };
}

// ---------- 1. Did the whole market move? ----------

function hourlyPairs(a: Obs[], b: Obs[]): [number[], number[]] {
  const onTheHour = (o: Obs[]) => new Map(o.filter((x) => x.t % HOUR === 0).map((x) => [x.t, x.p]));
  const mb = onTheHour(b);
  const ma = onTheHour(a);
  const ra: number[] = [];
  const rb: number[] = [];
  for (const [t, p] of ma) {
    const p0 = ma.get(t - HOUR);
    const q = mb.get(t);
    const q0 = mb.get(t - HOUR);
    if (p0 && q && q0) {
      ra.push(ln(p0, p));
      rb.push(ln(q0, q));
    }
  }
  return [ra, rb];
}

/** `isSol` is set when SOL itself is under investigation: it can't be its own explanation. */
export function checkMarket(move: Move, token: Obs[], sol: Obs[], peers: Peer[], isSol = false): Check & { solPct: number | null; peerPct: number | null } {
  const R = RULES.market;
  const title = "The wider market";
  const solPct = changeOver(sol, move.startT, move.endT);
  const changes = peers.map((p) => changeOver(p.obs, move.startT, move.endT)).filter((x): x is number => x != null);
  if (solPct == null || changes.length < R.minPeers)
    return { fits: null, id: "market", title, reason: "Prices for SOL and the comparison tokens didn't load for these hours.", solPct, peerPct: null };

  const peerPct = median(changes);
  const same = changes.filter((x) => (move.up ? x > 0 : x < 0)).length;
  const total = Math.log(1 + move.pct / 100);

  // What SOL alone would have done to this token, going by how the two moved together all week.
  let bySol = 0;
  const [a, b] = hourlyPairs(token, sol);
  if (!isSol && a.length >= R.minHours) {
    const r = corr(a, b);
    if (r >= R.minCorr) bySol = (r * (stdev(a) / stdev(b)) * Math.log(1 + solPct / 100)) / total;
  }
  // What the middle comparison token did, if most of them went the same way.
  const byPeers = same / changes.length >= R.samePeers ? Math.log(1 + peerPct / 100) / total : 0;
  const share = Math.min(1, Math.max(bySol, byPeers, 0));

  if (share < R.partial) {
    const others = `the middle one of ${changes.length} established Solana tokens moved ${pctf(peerPct)}`;
    const reason = `In the same hours ${isSol ? "" : `SOL moved ${pctf(solPct)} and `}${others}. That's too little to explain ${pctf(move.pct, 0)}.`;
    return { fits: false, id: "market", title, reason, solPct, peerPct };
  }

  const strong = share >= R.strong;
  return {
    fits: true,
    id: "market",
    title: strong ? "Most of this was the wider market" : "Part of this was the wider market",
    short: strong ? "mostly the wider market" : "partly the wider market",
    confidence: strong ? "strong" : "partial",
    evidence: [
      ...(isSol ? [] : [`SOL moved ${pctf(solPct)} in the same hours.`]),
      `${same} of ${changes.length} established Solana tokens ${move.up ? "rose" : "fell"} too. The middle one moved ${pctf(peerPct)}.`,
      share >= 0.95 ? "That's enough to account for all of it." : `That accounts for roughly ${Math.round(share * 10) * 10}% of the move.`,
    ],
    solPct,
    peerPct,
  };
}

// ---------- 2. Did a few wallets do most of the trading? ----------

export type SwapSample = { swaps: number; wallets: number; hours: number; top5: number };

/** Who is in the swap list, whatever period it covers. */
export function swapSample(trades: Trade[]): SwapSample | null {
  if (trades.length < 2) return null;
  const by = new Map<string, number>();
  let total = 0;
  for (const t of trades) {
    by.set(t.from, (by.get(t.from) || 0) + t.usd);
    total += t.usd;
  }
  if (!total) return null;
  const top = [...by.values()].sort((a, b) => b - a).slice(0, 5).reduce((s, x) => s + x, 0);
  const ts = trades.map((t) => t.t);
  return { swaps: trades.length, wallets: by.size, hours: (Math.max(...ts) - Math.min(...ts)) / HOUR, top5: top / total };
}

export function checkWallets(move: Move, trades: Trade[], moveVolume: number, now = Date.now()): Check {
  const R = RULES.wallets;
  const title = "A few wallets doing most of the trading";
  if (!trades.length) return { fits: null, id: "wallets", title, reason: "CoinGecko listed no recent swaps for this pool." };
  const inMove = trades.filter((t) => t.t >= move.startT && t.t <= move.endT + 5 * 60_000);
  const seen = inMove.reduce((s, t) => s + t.usd, 0);
  const coverage = moveVolume > 0 ? Math.min(1, seen / moveVolume) : 0;
  if (inMove.length < R.minSwaps || coverage < R.minCoverage) {
    const back = `The swap list only goes back ${hrs((now - Math.min(...trades.map((t) => t.t))) / HOUR)}`;
    const reason =
      inMove.length === 0
        ? `${back}, and the move ended ${hrs((now - move.endT) / HOUR)} ago.`
        : `${back}, which covers ${coverage < 0.01 ? "under 1" : Math.round(coverage * 100)}% of what traded during the move.`;
    return { fits: null, id: "wallets", title, reason };
  }
  const s = swapSample(inMove)!;
  const share = `The top 5 wallets made ${Math.round(s.top5 * 100)}% of the volume, out of ${s.wallets} wallets`;
  if (s.top5 < R.partial) return { fits: false, id: "wallets", title, reason: `${share}.` };
  const strong = s.top5 >= R.strong;
  return {
    fits: true,
    id: "wallets",
    title: "A few wallets did most of the trading",
    short: "a few wallets did most of the trading",
    confidence: strong ? "strong" : "partial",
    evidence: [`${share}.`, `Based on ${s.swaps} swaps, about ${Math.round(coverage * 100)}% of what traded during the move.`],
    caveat: "That's normal in many established pools, where a few market makers or bots do most of the trading. An app that signs for its users can also look like one busy wallet.",
  };
}

// ---------- 3. How much money did it take? ----------

// Pools where both sides are always worth the same (x*y=k). Only there does total liquidity give the depth.
const CONSTANT_PRODUCT = new Set(["raydium", "pumpswap", "fluxbeam", "saros-amm", "dexlab"]);

/**
 * In an x*y=k pool the money side is worth half the liquidity and grows with the square root of price,
 * so the money needed to move between two prices follows from today's liquidity.
 * Prices are in the pool's own money (SOL or dollars). In dollars alone, SOL's moves would look like trades.
 */
export function moneyToMove(liquidityNow: number, priceNow: number, from: number, to: number) {
  const side = (p: number) => (liquidityNow / 2) * Math.sqrt(p / priceNow);
  const start = side(from);
  return { net: Math.abs(side(to) - start), impactOf1k: ((1 + 1000 / start) ** 2 - 1) * 100 };
}

export type Depth = { dex: string; liquidity: number; pricedInMoney: boolean; from: number; to: number; now: number };

export function checkDepth(move: Move, p: Depth): Check {
  const R = RULES.depth;
  const title = "A pool that's cheap to move";
  if (!CONSTANT_PRODUCT.has(p.dex))
    return { fits: null, id: "depth", title, reason: "This type of pool bunches its liquidity around certain prices, so CoinGecko's total doesn't show how deep it is." };
  if (!p.pricedInMoney) return { fits: null, id: "depth", title, reason: "This pool trades against another token, so its depth can't be put in dollars." };
  if (!(p.liquidity > 0 && p.now > 0 && p.from > 0 && p.to > 0)) return { fits: null, id: "depth", title, reason: "CoinGecko didn't report this pool's liquidity." };
  const { net, impactOf1k } = moneyToMove(p.liquidity, p.now, p.from, p.to);
  const one = impactOf1k >= 10 ? Math.round(impactOf1k) : +impactOf1k.toFixed(1);
  if (impactOf1k < R.partialImpact) return { fits: false, id: "depth", title, reason: `When the move began, a $1,000 trade shifted this pool's price by ${one < 0.1 ? "under 0.1" : `about ${one}`}%.` };
  const strong = impactOf1k >= R.strongImpact;
  return {
    fits: true,
    id: "depth",
    title: "It didn't take much money",
    short: `about ${roughUsd(net)} of net ${move.up ? "buying" : "selling"} was enough`,
    confidence: strong ? "strong" : "partial",
    evidence: [
      `About ${roughUsd(net)} of net ${move.up ? "buying" : "selling"} takes this pool from ${move.up ? "the low to the high" : "the high to the low"}.`,
      `When the move began, a single $1,000 trade shifted the price about ${one}%.`,
    ],
    caveat: "An estimate from today's liquidity. It assumes nobody added or pulled liquidity along the way.",
  };
}

// ---------- 4. Was the pool brand new? ----------

export function checkNewPool(move: Move, createdAt: number | null): Check {
  const R = RULES.newPool;
  const title = "A brand-new pool";
  if (!createdAt) return { fits: null, id: "new_pool", title, reason: "CoinGecko doesn't say when this pool opened." };
  const age = Math.max(0, (move.startT - createdAt) / HOUR);
  if (age > R.partialHours) return { fits: false, id: "new_pool", title, reason: `The pool was already ${hrs(age)} old when the move began.` };
  return {
    fits: true,
    id: "new_pool",
    title: "The pool was brand new",
    short: "a brand-new pool finding its price",
    confidence: age <= R.strongHours ? "strong" : "partial",
    evidence: [age < 1 ? "The move began within an hour of the pool opening." : `The pool opened ${hrs(age)} before the move began, so there was little trading history to anchor the price.`],
  };
}

// ---------- 5. Did volume rise before the price did? ----------

/** `before` is every candle up to the start of the move, oldest first. */
export function checkVolumeFirst(move: Move, before: Candle[]): Check & { multiple: number | null } {
  const R = RULES.volumeFirst;
  const title = "Volume rising before the price";
  const h = R.hours;
  const windows: number[] = [];
  for (let k = 0; k + h <= before.length - h; k++) windows.push(before.slice(k, k + h).reduce((s, c) => s + c.v, 0));
  if (windows.length < R.minWindows)
    return { fits: null, id: "volume_first", title, reason: "There isn't enough trading before the move to compare with.", multiple: null };

  const last = before.slice(-h);
  const sum = last.reduce((s, c) => s + c.v, 0);
  const typical = Math.max(median(windows), MIN_TYPICAL_USD);
  const multiple = sum / typical;
  const asBusy = windows.filter((w) => w >= sum).length;
  const rare = asBusy / windows.length;
  const lead = `The ${h} hours before saw ${sum < 1 ? "under $1" : usd(sum)} traded, against ${typicalUsd(typical)} in a typical ${h} hours`;

  if (multiple < R.partial || rare > R.partialRare) return { fits: false, id: "volume_first", title, reason: `${lead}.`, multiple };

  // If the price was already moving, busy trading is part of that move and not a head start on this one.
  const drift = Math.abs(ln(last[0].o, last[h - 1].c));
  if (drift > Math.max(0.25 * Math.abs(Math.log(1 + move.pct / 100)), 0.05))
    return { fits: false, id: "volume_first", title, reason: `${lead}, but the price was already swinging then.`, multiple };

  const strong = multiple >= R.strong && rare <= R.strongRare;
  return {
    fits: true,
    id: "volume_first",
    title: "Volume rose before the price did",
    short: "volume rose first",
    confidence: strong ? "strong" : "partial",
    evidence: [`${lead}, while the price held still.`, asBusy ? `Only ${asBusy} of ${windows.length} earlier ${h}-hour stretches were that busy.` : `None of the ${windows.length} earlier ${h}-hour stretches were that busy.`],
    caveat: "That can be early buying. It can also be a bot, or a trade that had nothing to do with it.",
    multiple,
  };
}

// ---------- Together ----------

const ORDER = ["market", "wallets", "depth", "new_pool", "volume_first"];

export function sortChecks(all: Check[]) {
  const at = (x: { id: string }) => ORDER.indexOf(x.id);
  const fits = all.filter((c): c is { fits: true } & Hypothesis => c.fits === true);
  const note = (c: Check) => ({ id: c.id, title: c.title, reason: (c as CheckNote).reason });
  return {
    hypotheses: fits
      .sort((a, b) => Number(b.confidence === "strong") - Number(a.confidence === "strong") || at(a) - at(b))
      .map(({ id, title, short, confidence, evidence, caveat }) => ({ id, title, short, confidence, evidence, ...(caveat ? { caveat } : {}) })),
    ruledOut: all.filter((c) => c.fits === false).sort((a, b) => at(a) - at(b)).map(note),
    unchecked: all.filter((c) => c.fits === null).sort((a, b) => at(a) - at(b)).map(note),
  };
}
