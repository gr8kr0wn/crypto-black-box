// Which token does a case open on? CoinGecko's answers are faked here, so no key or network is needed.
import assert from "node:assert/strict";
import { afterEach, describe, test } from "node:test";
import { resolvePool } from "../lib/engine";
import { trades } from "../lib/cg";

const SOL = "So11111111111111111111111111111111111111112";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const GRAM = "CxTqGram1111111111111111111111111111111Z1GC";
const WIF = "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm";
const HAT = "HatHat1111111111111111111111111111111111111";
const RENDER = "rndrizKT3MK1iimdxRdWabcF7Zg7AR5T4nud4EkHBof";
const FAKE = "7wcT8pY4Fake1111111111111111111111111111111";
const names: Record<string, [string, string, string?]> = { [RENDER]: ["RENDER", "Render Token", "render-token"], [FAKE]: ["RENDER", "Render"],  [SOL]: ["SOL", "Wrapped SOL"], [USDC]: ["USDC", "USD Coin"], [GRAM]: ["GRAM", "Gram"], [WIF]: ["$WIF", "dogwifhat"], [HAT]: ["WIFHAT", "Wif Hat"] };

type P = { address: string; base: string; quote: string; liq: number; vol: number; wallets?: number };
const item = (p: P) => ({
  id: `solana_${p.address}`,
  attributes: { address: p.address, name: `${names[p.base][0]} / ${names[p.quote][0]}`, base_token_price_usd: "0.7", quote_token_price_usd: "1.0", reserve_in_usd: String(p.liq), volume_usd: { h24: String(p.vol) }, fdv_usd: "123", transactions: { h24: { buys: 9, sells: 1, buyers: (p.wallets ?? 9) - 1, sellers: 1 } } },
  relationships: { base_token: { data: { id: `solana_${p.base}` } }, quote_token: { data: { id: `solana_${p.quote}` } }, dex: { data: { id: "raydium" } } },
});
const included = Object.entries(names).map(([address, [symbol, name, listed]]) => ({ id: `solana_${address}`, attributes: { address, symbol, name, coingecko_coin_id: listed ?? null } }));

const real = globalThis.fetch;
afterEach(() => void (globalThis.fetch = real));
/** Answers by the first path that matches. Anything else is a 404, as CoinGecko does for an unknown pool. */
function fake(routes: Record<string, unknown>) {
  globalThis.fetch = (async (url: string) => {
    const hit = Object.entries(routes).find(([k]) => String(url).includes(k));
    return new Response(JSON.stringify(hit?.[1] ?? {}), { status: hit ? 200 : 404 });
  }) as typeof fetch;
}

describe("a pasted address", () => {
  test("opens that token even when it's second in its biggest pool", async () => {
    // The bug: USDC's biggest-looking pool is GRAM / USDC, and the case opened on GRAM.
    fake({ [`/tokens/${USDC}/pools`]: { data: [item({ address: "poolA", base: GRAM, quote: USDC, liq: 7.3e9, vol: 4e5 })], included } });
    const r = await resolvePool(USDC);
    assert.equal(r?.pool.base?.address, USDC);
    assert.equal(r?.pool.priceUsd, 1);
    assert.equal(r?.pool.fdv, null, "GRAM's valuation must not be shown as USDC's");
    assert.equal(r?.pool.tx24.sells, 9, "a buy of GRAM is a sale of USDC");
  });
  test("prefers a pool with real trading over one with inflated liquidity", async () => {
    fake({ [`/tokens/${USDC}/pools`]: { data: [item({ address: "fake", base: GRAM, quote: USDC, liq: 7.3e9, vol: 4e5 }), item({ address: "real", base: SOL, quote: USDC, liq: 3e7, vol: 2e8, wallets: 9000 })], included } });
    assert.equal((await resolvePool(USDC))?.pool.address, "real");
  });
  test("of a pool opens the token that isn't SOL or a dollar", async () => {
    const pool = "Poo1111111111111111111111111111111111111111";
    fake({ [`/pools/${pool}`]: { data: item({ address: pool, base: SOL, quote: WIF, liq: 1e6, vol: 1e6 }), included } });
    assert.equal((await resolvePool(pool))?.pool.base?.address, WIF);
  });
});

describe("a ticker", () => {
  test("opens the exact match, not a bigger token with a longer name", async () => {
    fake({ "/search/pools": { data: [item({ address: "big", base: HAT, quote: SOL, liq: 9e7, vol: 9e7 }), item({ address: "wif", base: WIF, quote: SOL, liq: 1e6, vol: 1e6 })], included } });
    const r = await resolvePool("$wif");
    assert.equal(r?.pool.address, "wif");
    assert.equal(r?.exact, true);
  });
  test("opens the token people trade, not a fake with made-up liquidity", async () => {
    // Numbers from 22 December 2026: the fake claimed $1.7B of liquidity and had 6 wallets trading it.
    fake({
      "/search/pools": {
        data: [
          item({ address: "fakePool", base: FAKE, quote: USDC, liq: 1_726_081_343, vol: 128_748, wallets: 6 }),
          item({ address: "small", base: RENDER, quote: SOL, liq: 155_572, vol: 15_955, wallets: 120 }),
          item({ address: "main", base: RENDER, quote: SOL, liq: 234_281, vol: 88_075, wallets: 600 }),
        ],
        included,
      },
    });
    assert.equal((await resolvePool("RENDER"))?.pool.address, "main");
  });
  test("still opens a new token nobody lists yet, when that's what people are trading", async () => {
    fake({ "/search/pools": { data: [item({ address: "quiet", base: RENDER, quote: SOL, liq: 2e4, vol: 1e3, wallets: 40 }), item({ address: "hot", base: FAKE, quote: SOL, liq: 7e4, vol: 4e6, wallets: 5000 })], included } });
    assert.equal((await resolvePool("render"))?.pool.address, "hot");
  });
  test("is marked as a closest match when nothing fits exactly", async () => {
    fake({ "/search/pools": { data: [item({ address: "big", base: HAT, quote: SOL, liq: 9e7, vol: 9e7 })], included } });
    assert.equal((await resolvePool("wifh"))?.exact, false);
  });
});

test("a busy data provider is reported as busy, not as an unknown token", { timeout: 20_000 }, async () => {
  globalThis.fetch = (async () => new Response("{}", { status: 429 })) as typeof fetch;
  await assert.rejects(resolvePool(USDC), /busy/);
});

test("buys and sells are read from the token's side, not the pool's", async () => {
  const row = (from: string, to: string, kind: string) => ({ attributes: { block_timestamp: "2026-12-22T18:00:00Z", kind, volume_in_usd: "5", tx_from_address: "w", tx_hash: "h", from_token_address: from, to_token_address: to } });
  fake({ "/trades": { data: [row(USDC, GRAM, "buy"), row(GRAM, USDC, "sell")] } });
  assert.deepEqual((await trades("poolA", USDC)).map((t) => t.kind), ["sell", "buy"]);
  assert.deepEqual((await trades("poolA", GRAM)).map((t) => t.kind), ["buy", "sell"]);
});
