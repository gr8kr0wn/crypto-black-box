import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Candle, Trade } from "../lib/cg";
import {
  HOUR,
  Move,
  Obs,
  Peer,
  biggestSwing,
  changeOver,
  checkDepth,
  checkMarket,
  checkNewPool,
  checkVolumeFirst,
  checkWallets,
  moneyToMove,
  observations,
  sortChecks,
  unusual,
} from "../lib/checks";

const T0 = Date.UTC(2026, 11, 15, 0);
/** Hourly prices starting at T0. */
const line = (prices: number[]): Obs[] => prices.map((p, k) => ({ t: T0 + k * HOUR, p }));
/** A week of prices that wobble a little and end `pct` higher, moving only between two hours. */
const week = (pct: number, from = 100, to = 120): Obs[] =>
  line(Array.from({ length: 169 }, (_, k) => (1 + (pct / 100) * Math.min(1, Math.max(0, (k - from) / (to - from)))) * (1 + 0.001 * Math.sin(k * 1.7))));
const peers = (pct: number): Peer[] => Array.from({ length: 10 }, (_, k) => ({ symbol: `T${k}`, mint: `m${k}`, obs: week(pct + k * 0.1) }));
const candle = (k: number, v: number, p = 1): Candle => ({ t: T0 + k * HOUR, o: p, h: p, l: p, c: p, v });
const move = (pct: number, from = 100, to = 120): Move => ({ startT: T0 + from * HOUR, endT: T0 + to * HOUR, pct, up: pct > 0 });

describe("the move", () => {
  test("is measured between hourly closes, so one odd trade can't stretch it", () => {
    const c: Candle[] = [1, 1, 1.1, 1.2, 1.2].map((p, k) => ({ t: T0 + k * HOUR, o: p, h: k === 3 ? 50 : p, l: k === 1 ? 0.01 : p, c: p, v: 1 }));
    const s = biggestSwing(observations(c, T0 + 5 * HOUR))!;
    assert.ok(s.up);
    assert.equal(Math.round(s.pct), 20);
  });
  test("picks whichever is larger, the run-up or the drop", () => {
    assert.equal(biggestSwing(line([10, 12, 6, 7]))!.up, false);
    assert.equal(biggestSwing(line([10, 9, 20, 15]))!.up, true);
  });
  test("counts how many comparison tokens swung less", () => {
    assert.deepEqual(unusual(300, peers(8)), { bigger: 10, of: 10 });
    assert.deepEqual(unusual(4, peers(8)), { bigger: 0, of: 10 });
  });
});

describe("the wider market", () => {
  test("is ruled out when SOL and the comparison tokens stood still, whichever way the token went", () => {
    for (const pct of [80, -40]) assert.equal(checkMarket(move(pct), week(pct), week(0), peers(0)).fits, false);
  });
  test("fits when most of them made the same move in the same hours", () => {
    const c = checkMarket(move(-11), week(-11), week(-5), peers(-10));
    assert.equal(c.fits, true);
    assert.equal(c.fits && c.confidence, "strong");
  });
  test("ignores moves the others made at a different time", () => {
    const later = Array.from({ length: 10 }, (_, k) => ({ symbol: `T${k}`, mint: `m${k}`, obs: week(60, 130, 160) }));
    assert.equal(checkMarket(move(60), week(60), week(0), later).fits, false);
  });
  test("can't explain SOL with SOL", () => {
    const c = checkMarket(move(-20), week(-20), week(-20), peers(0), true);
    assert.equal(c.fits, false);
    assert.doesNotMatch(c.fits === false ? c.reason : "", /SOL moved/);
  });
  test("says so when prices didn't load", () => {
    assert.equal(checkMarket(move(50), week(50), [], peers(0)).fits, null);
    assert.equal(checkMarket(move(50), week(50), week(0), peers(0).slice(0, 3)).fits, null);
  });
  test("a token that didn't exist yet has no price for those hours", () => {
    assert.equal(changeOver(line([1, 2, 3]).map((o) => ({ ...o, t: o.t + 200 * HOUR })), T0, T0 + 20 * HOUR), null);
  });
});

describe("a few wallets", () => {
  const now = T0 + 150 * HOUR;
  const swaps = (n: number, at: number, whale: number): Trade[] =>
    Array.from({ length: n }, (_, k) => ({ t: at + k * 1000, kind: "buy", usd: k < 5 ? whale : 10, from: k < 5 ? `w${k}` : `x${k}`, tx: String(k) }));
  test("can't be judged from swaps made after the move ended", () => {
    const c = checkWallets(move(50), swaps(300, now - 2 * HOUR, 9999), 50_000, now);
    assert.equal(c.fits, null);
    assert.match(c.fits === null ? c.reason : "", /only goes back 2 hours, and the move ended 30 hours ago/);
  });
  test("can't be judged from a sliver of the trading", () => {
    assert.equal(checkWallets(move(50), swaps(300, T0 + 110 * HOUR, 1000), 5_000_000, now).fits, null);
  });
  test("fits or is ruled out when the swaps cover the move", () => {
    assert.equal(checkWallets(move(50), swaps(300, T0 + 110 * HOUR, 5000), 28_000, now).fits, true);
    assert.equal(checkWallets(move(50), swaps(300, T0 + 110 * HOUR, 10), 3_000, now).fits, false);
  });
});

describe("how much money it took", () => {
  test("follows x*y=k: four times the price doubles the money side of the pool", () => {
    // $100K of liquidity at a price of 1 is $50K a side. At a quarter of the price that side held $25K.
    assert.equal(Math.round(moneyToMove(100_000, 1, 0.25, 1).net), 25_000);
    assert.equal(Math.round(moneyToMove(100_000, 1, 1, 0.25).net), 25_000);
  });
  test("a deep pool is ruled out and a shallow one fits", () => {
    assert.equal(checkDepth(move(10), { dex: "raydium", liquidity: 50e6, pricedInMoney: true, from: 1, to: 1.1, now: 1.1 }).fits, false);
    assert.equal(checkDepth(move(300), { dex: "pumpswap", liquidity: 60_000, pricedInMoney: true, from: 0.25, to: 1, now: 1 }).fits, true);
  });
  test("isn't guessed for pools that concentrate liquidity, or trade against another token", () => {
    const p = { liquidity: 60_000, from: 0.25, to: 1, now: 1 };
    assert.equal(checkDepth(move(300), { ...p, dex: "orca", pricedInMoney: true }).fits, null);
    assert.equal(checkDepth(move(300), { ...p, dex: "raydium", pricedInMoney: false }).fits, null);
  });
});

test("a new pool is judged by its age when the move began, not its age today", () => {
  assert.equal(checkNewPool(move(50), T0 + 95 * HOUR).fits, true);
  assert.equal(checkNewPool(move(50), T0).fits, false);
  assert.equal(checkNewPool(move(50), null).fits, null);
});

describe("volume before the price", () => {
  const flat = Array.from({ length: 60 }, (_, k) => candle(k, 100 + (k % 5)));
  test("one busy hour the day before doesn't count", () => {
    const c = flat.map((x, k) => (k === 36 ? { ...x, v: 2500 } : x));
    assert.equal(checkVolumeFirst(move(40, 60, 80), c).fits, false);
  });
  test("a sustained rise just before the move does", () => {
    const c = flat.map((x, k) => (k >= 54 ? { ...x, v: 500 } : x));
    const r = checkVolumeFirst(move(40, 60, 80), c);
    assert.equal(r.fits, true);
    assert.equal(r.fits && r.confidence, "strong");
  });
  test("doesn't count if the price was already swinging", () => {
    const c = flat.map((x, k) => (k >= 54 ? { ...candle(k, 500, 1 - (k - 53) * 0.05) } : x));
    assert.equal(checkVolumeFirst(move(40, 60, 80), c).fits, false);
  });
  test("needs enough history to compare with", () => {
    assert.equal(checkVolumeFirst(move(40, 10, 20), flat.slice(0, 10)).fits, null);
  });
});

test("every check lands in exactly one list, strongest first", () => {
  const all = [
    checkMarket(move(80), week(80), week(0), peers(0)),
    checkWallets(move(80), [], 1000),
    checkDepth(move(80), { dex: "raydium", liquidity: 300_000, pricedInMoney: true, from: 1, to: 1.8, now: 1.8 }),
    checkNewPool(move(80), T0 + 99 * HOUR),
    checkVolumeFirst(move(80), []),
  ];
  const s = sortChecks(all);
  assert.equal(s.hypotheses.length + s.ruledOut.length + s.unchecked.length, 5);
  assert.deepEqual(s.hypotheses.map((h) => h.confidence), ["strong", "partial"]);
  assert.deepEqual(s.ruledOut.map((c) => c.id), ["market"]);
});
