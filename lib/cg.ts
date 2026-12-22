// CoinGecko API client (server-only). Works with the free Demo key or a paid (Analyst/Pro) key.
// Docs: https://docs.coingecko.com

const PLAN = (process.env.COINGECKO_PLAN || "demo").toLowerCase();
const KEY = process.env.COINGECKO_API_KEY || "";
const BASE = PLAN === "pro" ? "https://pro-api.coingecko.com/api/v3" : "https://api.coingecko.com/api/v3";
const HEADER = PLAN === "pro" ? "x-cg-pro-api-key" : "x-cg-demo-api-key";

export const NETWORK = "solana";

export class CGError extends Error {
  status: number;
  constructor(msg: string, status: number) {
    super(msg);
    this.status = status;
  }
}

// CoinGecko's onchain endpoints need a key. Without one, the same onchain dataset is served by
// GeckoTerminal (CoinGecko's DEX data product), which uses an identical JSON:API format.
const GT = "https://api.geckoterminal.com/api/v2";
let onchainKeyRejected = false;

export async function cg<T = any>(path: string, revalidate = 120): Promise<T> {
  const onchain = path.startsWith("/onchain/");
  if (onchain && (!KEY || onchainKeyRejected)) return fetchJson<T>(`${GT}${path.slice("/onchain".length)}`, { accept: "application/json;version=20230302" }, revalidate, path);
  try {
    const headers: Record<string, string> = { accept: "application/json" };
    if (KEY) headers[HEADER] = KEY;
    return await fetchJson<T>(`${BASE}${path}`, headers, revalidate, path);
  } catch (e) {
    if (onchain && e instanceof CGError && (e.status === 401 || e.status === 403)) {
      onchainKeyRejected = true;
      return fetchJson<T>(`${GT}${path.slice("/onchain".length)}`, { accept: "application/json;version=20230302" }, revalidate, path);
    }
    throw e;
  }
}

async function fetchJson<T>(url: string, headers: Record<string, string>, revalidate: number, path: string): Promise<T> {
  let lastErr: any;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { headers, next: { revalidate } });
      if (res.status === 429) {
        await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
        lastErr = new CGError("The data provider is busy right now. Give it a minute and try again.", 429);
        continue;
      }
      if (!res.ok) {
        console.error(`data ${res.status} on ${path}`);
        throw new CGError(res.status === 404 ? "No market data found for that token." : "Market data is temporarily unavailable. Try again in a minute.", res.status);
      }
      return (await res.json()) as T;
    } catch (e) {
      lastErr = e;
      if (e instanceof CGError && e.status !== 429) throw e;
    }
  }
  throw lastErr;
}

export const num = (v: any): number => {
  const n = typeof v === "number" ? v : parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};

// ---------- Types ----------
export type TokenRef = {
  id: string;
  address: string;
  name: string;
  symbol: string;
  image?: string | null;
  coingeckoId?: string | null;
};

export type Pool = {
  address: string;
  name: string;
  dex: string;
  priceUsd: number;
  quotePriceUsd: number;
  /** null when the figure describes the pool's other token. */
  fdv: number | null;
  marketCap: number | null;
  liquidity: number;
  createdAt: string | null;
  change: { m5: number; h1: number; h6: number; h24: number };
  volume: { m5: number; h1: number; h6: number; h24: number };
  tx24: { buys: number; sells: number; buyers: number; sellers: number };
  tx1: { buys: number; sells: number; buyers: number; sellers: number };
  base: TokenRef | null;
  quote: TokenRef | null;
};

export type Candle = { t: number; o: number; h: number; l: number; c: number; v: number };

export type Trade = {
  t: number;
  kind: "buy" | "sell";
  usd: number;
  from: string;
  tx: string;
};

// ---------- Parsing ----------
function tokenFromIncluded(included: any[] | undefined, id: string | undefined): TokenRef | null {
  if (!id) return null;
  const t = (included || []).find((x) => x.id === id);
  const address = id.replace(/^solana_/, "");
  if (!t) return { id, address, name: address.slice(0, 6), symbol: "?", image: null };
  const a = t.attributes || {};
  return {
    id,
    address: a.address || address,
    name: a.name || "",
    symbol: (a.symbol || "").replace(/^\$/, ""),
    image: a.image_url && a.image_url !== "missing.png" ? a.image_url : null,
    coingeckoId: a.coingecko_coin_id || null,
  };
}

function txs(o: any) {
  return { buys: num(o?.buys), sells: num(o?.sells), buyers: num(o?.buyers), sellers: num(o?.sellers) };
}

export function parsePool(p: any, included?: any[]): Pool {
  const a = p.attributes || {};
  const r = p.relationships || {};
  return {
    address: a.address || String(p.id || "").replace(/^solana_/, ""),
    name: a.name || "",
    dex: r.dex?.data?.id || "",
    priceUsd: num(a.base_token_price_usd),
    quotePriceUsd: num(a.quote_token_price_usd),
    fdv: num(a.fdv_usd),
    marketCap: num(a.market_cap_usd),
    liquidity: num(a.reserve_in_usd),
    createdAt: a.pool_created_at || null,
    change: {
      m5: num(a.price_change_percentage?.m5),
      h1: num(a.price_change_percentage?.h1),
      h6: num(a.price_change_percentage?.h6),
      h24: num(a.price_change_percentage?.h24),
    },
    volume: {
      m5: num(a.volume_usd?.m5),
      h1: num(a.volume_usd?.h1),
      h6: num(a.volume_usd?.h6),
      h24: num(a.volume_usd?.h24),
    },
    tx24: txs(a.transactions?.h24),
    tx1: txs(a.transactions?.h1),
    base: tokenFromIncluded(included, r.base_token?.data?.id),
    quote: tokenFromIncluded(included, r.quote_token?.data?.id),
  };
}

function poolList(json: any): Pool[] {
  return (json?.data || []).map((p: any) => parsePool(p, json.included));
}

// ---------- Which token is the case about? ----------
// Tokens most pools are priced in. A pool that has one of these on one side is about the other side.
export const SOL_MINT = "So11111111111111111111111111111111111111112";
const PRICED_IN = new Set([
  SOL_MINT,
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", // USDC
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", // USDT
]);
export const isPricedIn = (mint?: string | null) => !!mint && PRICED_IN.has(mint);

/**
 * The same pool seen from one token's side, so `base` is always the token being looked at.
 * CoinGecko's buys, price change and valuation describe the pool's base token, so they flip or drop out.
 */
export function orient(p: Pool, mint: string): Pool {
  if (p.base?.address === mint || p.quote?.address !== mint) return p;
  const flip = (x: Pool["tx24"]) => ({ buys: x.sells, sells: x.buys, buyers: x.sellers, sellers: x.buyers });
  return {
    ...p,
    base: p.quote,
    quote: p.base,
    priceUsd: p.quotePriceUsd,
    quotePriceUsd: p.priceUsd,
    fdv: null,
    marketCap: null,
    change: { m5: 0, h1: 0, h6: 0, h24: 0 },
    tx24: flip(p.tx24),
    tx1: flip(p.tx1),
  };
}

/** A bare pool address doesn't say which token is meant: take the one that isn't SOL or a dollar. */
export function subjectSide(p: Pool): Pool {
  return p.quote && isPricedIn(p.base?.address) && !isPricedIn(p.quote.address) ? orient(p, p.quote.address) : p;
}

// ---------- Onchain (Solana) ----------
const INC = "include=base_token,quote_token,dex";

export async function trendingPools(duration: "1h" | "6h" | "24h" = "24h"): Promise<Pool[]> {
  return poolList(await cg(`/onchain/networks/${NETWORK}/trending_pools?${INC}&duration=${duration}`, 300));
}

export async function topPools(): Promise<Pool[]> {
  return poolList(await cg(`/onchain/networks/${NETWORK}/pools?${INC}&sort=h24_volume_usd_desc`, 300));
}

export async function newPools(): Promise<Pool[]> {
  return poolList(await cg(`/onchain/networks/${NETWORK}/new_pools?${INC}`, 120));
}

export async function getPool(address: string): Promise<Pool> {
  const json = await cg(`/onchain/networks/${NETWORK}/pools/${address}?${INC}`, 60);
  return parsePool(json.data, json.included);
}

export async function tokenPools(mint: string): Promise<Pool[]> {
  return poolList(await cg(`/onchain/networks/${NETWORK}/tokens/${mint}/pools?${INC}`, 300));
}

export async function searchPools(query: string): Promise<Pool[]> {
  return poolList(
    await cg(`/onchain/search/pools?query=${encodeURIComponent(query)}&network=${NETWORK}&${INC}`, 300)
  );
}

export async function ohlcv(
  pool: string,
  timeframe: "minute" | "hour" | "day" = "hour",
  aggregate = 1,
  limit = 168,
  /** Which of the pool's two tokens to price. Without it, CoinGecko prices the base token. */
  token?: string
): Promise<Candle[]> {
  const json = await cg(
    `/onchain/networks/${NETWORK}/pools/${pool}/ohlcv/${timeframe}?aggregate=${aggregate}&limit=${limit}&currency=usd${
      token ? `&token=${token}&include_empty_intervals=true` : ""
    }`,
    120
  );
  const list: any[] = json?.data?.attributes?.ohlcv_list || [];
  return list
    .map((r) => ({ t: num(r[0]) * 1000, o: num(r[1]), h: num(r[2]), l: num(r[3]), c: num(r[4]), v: num(r[5]) }))
    .sort((a, b) => a.t - b.t);
}

/** The pool's last 300 swaps from the past 24 hours: all a free CoinGecko key can see. */
export async function trades(pool: string, token: string): Promise<Trade[]> {
  const json = await cg(`/onchain/networks/${NETWORK}/pools/${pool}/trades`, 60);
  return (json?.data || [])
    .map((d: any) => {
      const a = d.attributes || {};
      return {
        t: new Date(a.block_timestamp).getTime(),
        // `kind` is written from the base token's side, so read the direction off the token itself.
        kind: a.to_token_address === token ? "buy" : a.from_token_address === token ? "sell" : a.kind === "sell" ? "sell" : "buy",
        usd: num(a.volume_in_usd),
        from: a.tx_from_address || "",
        tx: a.tx_hash || "",
      } as Trade;
    })
    .filter((t: Trade) => Number.isFinite(t.t));
}

export type TokenInfo = {
  name: string;
  symbol: string;
  image: string | null;
  coingeckoId: string | null;
  description: string;
  categories: string[];
  twitter: string | null;
  websites: string[];
  gtScore: number | null;
  holders: { count: number | null; top10: number | null };
  mintAuthority: string | null;
  freezeAuthority: string | null;
};

// The API reports revoked authorities as "no" (or empty); only a real address means it's still active.
const authority = (v: any): string | null => {
  if (v == null) return null;
  const t = String(v).trim().toLowerCase();
  return !t || ["no", "none", "null", "false", "revoked", "0"].includes(t) ? null : String(v);
};

export async function tokenInfo(mint: string): Promise<TokenInfo | null> {
  try {
    const json = await cg(`/onchain/networks/${NETWORK}/tokens/${mint}/info`, 1800);
    const a = json?.data?.attributes || {};
    return {
      name: a.name || "",
      symbol: (a.symbol || "").replace(/^\$/, ""),
      image: a.image_url && a.image_url !== "missing.png" ? a.image_url : null,
      coingeckoId: a.coingecko_coin_id || null,
      description: (a.description || "").slice(0, 600),
      categories: a.categories || [],
      twitter: a.twitter_handle || null,
      websites: a.websites || [],
      gtScore: a.gt_score != null ? num(a.gt_score) : null,
      holders: {
        count: a.holders?.count != null ? num(a.holders.count) : null,
        top10: a.holders?.distribution_percentage?.top_10 != null ? num(a.holders.distribution_percentage.top_10) : null,
      },
      mintAuthority: authority(a.mint_authority),
      freezeAuthority: authority(a.freeze_authority),
    };
  } catch {
    return null;
  }
}

// ---------- Aggregated market ----------
export type Category = {
  id: string;
  name: string;
  marketCap: number;
  change24: number;
  volume24: number;
  topImages: string[];
};

export async function categories(): Promise<Category[]> {
  const json: any[] = await cg(`/coins/categories?order=market_cap_change_24h_desc`, 600);
  return (json || []).map((c) => ({
    id: c.id,
    name: c.name,
    marketCap: num(c.market_cap),
    change24: num(c.market_cap_change_24h),
    volume24: num(c.volume_24h),
    topImages: (c.top_3_coins || []).filter(Boolean),
  }));
}

export type Global = {
  marketCap: number;
  volume: number;
  change24: number;
  btcDom: number;
  ethDom: number;
  active: number;
};

export async function global(): Promise<Global> {
  const json = await cg(`/global`, 300);
  const d = json?.data || {};
  return {
    marketCap: num(d.total_market_cap?.usd),
    volume: num(d.total_volume?.usd),
    change24: num(d.market_cap_change_percentage_24h_usd),
    btcDom: num(d.market_cap_percentage?.btc),
    ethDom: num(d.market_cap_percentage?.eth),
    active: num(d.active_cryptocurrencies),
  };
}

export type TrendingCoin = { id: string; name: string; symbol: string; thumb: string; rank: number | null; change24: number };
export type TrendingCat = { id: string; name: string; change24: number };

export async function trendingSearch(): Promise<{ coins: TrendingCoin[]; categories: TrendingCat[] }> {
  const json = await cg(`/search/trending`, 300);
  return {
    coins: (json?.coins || []).map((c: any) => ({
      id: c.item?.id,
      name: c.item?.name,
      symbol: c.item?.symbol,
      thumb: c.item?.small || c.item?.thumb,
      rank: c.item?.market_cap_rank ?? null,
      change24: num(c.item?.data?.price_change_percentage_24h?.usd),
    })),
    categories: (json?.categories || []).map((c: any) => ({
      id: c.slug || String(c.id),
      name: c.name,
      change24: num(c.data?.market_cap_change_percentage_24h?.usd),
    })),
  };
}

export type MarketCoin = {
  id: string;
  name: string;
  symbol: string;
  image: string;
  price: number;
  marketCap: number;
  volume: number;
  change1h: number;
  change24: number;
  change7d: number;
};

export async function marketsByCategory(category: string, perPage = 8): Promise<MarketCoin[]> {
  const json: any[] = await cg(
    `/coins/markets?vs_currency=usd&category=${encodeURIComponent(category)}&order=market_cap_desc&per_page=${perPage}&page=1&price_change_percentage=1h,24h,7d`,
    600
  );
  return (json || []).map((c) => ({
    id: c.id,
    name: c.name,
    symbol: c.symbol,
    image: c.image,
    price: num(c.current_price),
    marketCap: num(c.market_cap),
    volume: num(c.total_volume),
    change1h: num(c.price_change_percentage_1h_in_currency),
    change24: num(c.price_change_percentage_24h_in_currency ?? c.price_change_percentage_24h),
    change7d: num(c.price_change_percentage_7d_in_currency),
  }));
}

export async function marketChart(id: string, days = 7): Promise<{ t: number; p: number }[]> {
  const json = await cg(`/coins/${id}/market_chart?vs_currency=usd&days=${days}`, 900);
  return (json?.prices || []).map((p: any) => ({ t: p[0], p: num(p[1]) }));
}

export const SOL_USDC_POOL = "58oQChx4yWmvKdwLLZzBi4ChoCc2fqCUWBkwMihLYQo2"; // Raydium SOL/USDC
