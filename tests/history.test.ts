// A whole case file, start to finish, with CoinGecko's answers faked: which move does it pick, and what does it compare it with?
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { ask } from "../lib/ask";
import { investigate } from "../lib/engine";
import { HOUR } from "../lib/checks";

const SOL = "So11111111111111111111111111111111111111112";
const MINT = "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm";
const real = globalThis.fetch;
afterEach(() => void (globalThis.fetch = real));

/** Two weeks of hourly candles. `price` and `volume` take the hours left until now: 335 is the oldest, 0 is this hour. */
function market(price: (ago: number) => number, volume: (ago: number) => number, { hours = 336, opened = "2023-11-20T00:00:00Z" } = {}) {
  const thisHour = Math.floor(Date.now() / HOUR) * HOUR;
  const asked: string[] = [];
  const candles = Array.from({ length: hours }, (_, ago) => [(thisHour - ago * HOUR) / 1000, price(ago + 1), Math.max(price(ago + 1), price(ago)), Math.min(price(ago + 1), price(ago)), price(ago), volume(ago)]);
  const pool = {
    attributes: { address: "pool", name: "WIF / SOL", base_token_price_usd: String(price(0)), quote_token_price_usd: "60", reserve_in_usd: "3000000", pool_created_at: opened, volume_usd: { h24: "50000" }, transactions: { h24: { buys: 50, sells: 50, buyers: 40, sellers: 40 } } },
    relationships: { base_token: { data: { id: `solana_${MINT}` } }, quote_token: { data: { id: `solana_${SOL}` } }, dex: { data: { id: "raydium" } } },
  };
  const included = [{ id: `solana_${MINT}`, attributes: { address: MINT, symbol: "WIF", name: "dogwifhat" } }, { id: `solana_${SOL}`, attributes: { address: SOL, symbol: "SOL", name: "Wrapped SOL" } }];
  globalThis.fetch = (async (url: string) => {
    asked.push(String(url));
    const answer = String(url).includes("/ohlcv/") ? { data: { attributes: { ohlcv_list: candles } } }
      : String(url).includes("/market_chart") ? { prices: hourly(Number(new URL(url).searchParams.get("days"))) }
      : String(url).includes(`/tokens/${MINT}/pools`) ? { data: [pool], included }
      : String(url).includes("/trades") ? { data: [] }
      : null;
    return new Response(JSON.stringify(answer ?? {}), { status: answer ? 200 : 404 });
  }) as typeof fetch;
  return asked;
}
/** As CoinGecko does it: one price on every full hour since exactly `days` ago. The first one is spiky, to catch it being counted. */
function hourly(days: number) {
  const first = Math.ceil((Date.now() - days * 24 * HOUR) / HOUR) * HOUR;
  return Array.from({ length: Math.floor((Date.now() - first) / HOUR) + 1 }, (_, k) => [first + k * HOUR, k === 0 ? 600 : 60 + 0.1 * Math.sin(k)]);
}
const wobble = (ago: number) => 1 + 0.002 * Math.sin(ago * 1.7);

test("a move that starts right at the edge of the 7 days still has a week before it to compare with", async () => {
  // Flat for a week, busy for six hours, then up 50% over the first 60 hours of the 7 days.
  const asked = market((ago) => (ago >= 168 ? wobble(ago) : wobble(ago) * (1 + 0.5 * Math.min(1, (168 - ago) / 60))), (ago) => (ago >= 169 && ago < 175 ? 900 : 100 + (ago % 5)));
  const r = await investigate(MINT);
  assert.ok(r.move.hours >= 55 && r.move.hours <= 175, `${r.move.hours}h`);
  assert.equal(Math.round(r.move.pct / 5) * 5, 50);
  assert.ok(!r.unchecked?.some((c) => c.id === "volume_first"), "the volume check has to be able to run");
  assert.ok(r.hypotheses.some((h) => h.id === "volume_first"), JSON.stringify(r.ruledOut));
  assert.equal(asked.filter((u) => u.includes("/ohlcv/")).length, 1, "the extra week has to come in the same call");
  assert.ok(r.ruledOut?.some((c) => c.id === "market"), "SOL's price at the first hour has to be there too");
  assert.equal(r.peers?.length, 9);
  assert.deepEqual(r.unusual, { bigger: 9, of: 9 }, "only this week's swings count, for the ten as well");
});

test("a bigger swing from the week before is not the move, and doesn't reach the chart", async () => {
  // A 6x spike ten days ago, then 20% this week.
  market((ago) => (ago > 230 && ago < 250 ? 6 : ago > 60 ? wobble(ago) : wobble(ago) * 1.2), () => 100);
  const r = await investigate(MINT);
  assert.equal(Math.round(r.move.pct / 5) * 5, 20);
  const oldest = Date.now() - 7 * 24 * HOUR - 2 * HOUR;
  assert.ok(r.move.startT >= oldest && r.series.every((p) => p.t >= oldest));
});

test("nothing on the timeline happens before the pool opened", async () => {
  // Opened 25 minutes into its first candle, and ran from the first trade.
  const opened = Math.floor(Date.now() / HOUR) * HOUR - 19 * HOUR + 25 * 60_000;
  market((ago) => 1 + (20 - Math.min(20, ago)), (ago) => (ago > 15 ? 90_000 : 2_000), { hours: 20, opened: new Date(opened).toISOString() });
  const r = await investigate(MINT);
  assert.equal(r.timeline[0].title, "Pool opened");
  assert.ok(r.timeline.every((e) => e.t >= opened), JSON.stringify(r.timeline.map((e) => [new Date(e.t).toISOString(), e.title])));
  assert.equal(r.move.startT, opened);
  assert.ok(r.hypotheses.some((h) => h.id === "new_pool"));
  // There was no "before", so nothing may be compared with one.
  assert.equal(r.metrics.hasBefore, false);
  assert.doesNotMatch([...r.narrative.story, ...r.timeline.map((e) => `${e.title} ${e.detail}`)].join(" "), /typical|Before the move/);
});

test("without an AI, the Ask page still answers why", async () => {
  market((ago) => (ago >= 168 ? wobble(ago) : wobble(ago) * (1 + 0.5 * Math.min(1, (168 - ago) / 60))), (ago) => (ago >= 169 && ago < 175 ? 900 : 100 + (ago % 5)));
  const { answer, report, engine } = await ask(`why did ${MINT} move?`);
  assert.equal(engine, "rules");
  assert.match(answer[0], /^\$WIF rose 5\d% over/);
  assert.ok(answer.some((p) => p.startsWith(`${report!.hypotheses[0].title}.`)), answer.join(" | "));
  assert.ok(answer.some((p) => p.startsWith("Ruled out:")), answer.join(" | "));
  assert.equal(answer.join(" ").split(report!.hypotheses[0].evidence[0]).length, 2, "the evidence is said once");
});

test("a pool that was asleep isn't given a made-up typical hour", async () => {
  market((ago) => (ago > 60 ? wobble(ago) : wobble(ago) * (1 + (60 - ago) / 20)), (ago) => (ago > 60 ? 0.01 : 550_000));
  const r = await investigate(MINT);
  assert.match(r.narrative.story[0], /a typical hour saw under \$50 of \$WIF traded/);
  assert.ok(r.timeline.some((e) => /over 11,000× (typical|a typical hour)/.test(`${e.title} ${e.detail}`)), JSON.stringify(r.timeline.map((e) => [e.title, e.detail])));
  assert.match(r.ruledOut!.find((c) => c.id === "volume_first")!.reason, /saw under \$1 traded, against under \$50 in a typical 6 hours/);
});
