# THE CRYPTO BLACK BOX

> [!NOTE]
> **This branch, `post-submission-fixes`, is an upgrade made after the hackathon deadline. It isn't part of the entry, and it will be merged into `main` right after the results are announced.**
> The submitted version is [`main`](https://github.com/gr8kr0wn/crypto-black-box/tree/main), unchanged since 12 December 2026 (commit `e8a1557`). It is also what runs on the live site.

**Every pump has a history. Every trend has a beginning.**

*Don't just watch the market. Understand what's moving it.*

The Crypto Black Box does market forensics for Solana. It doesn't stop at "this token is up 40%". It investigates the move: it rebuilds the timeline, tests five possible explanations against the data, says which ones it ruled out, then writes a case file you can share and verify.

**▶ Demo video (75s):** [demo/Crypto-Black-Box-demo.mp4](demo/Crypto-Black-Box-demo.mp4) · **Live app:** https://crypto-black-box-zeta.vercel.app

Built for **Long Tail: a CoinGecko API Hackathon on Solana** (Superteam × CoinGecko API). Track: **Analytics, Data & Media**.

> The Black Box doesn't predict the future. It explains the present by investigating the past.

## What's different from `main`

- **Five checks that can each say no.** Every possible explanation is measured over the same hours as the move, and comes back as *fits*, *ruled out* or *couldn't check*. See [the five checks](#the-five-checks).
- **A fixed yardstick.** Moves are compared with ten established Solana tokens picked in advance, not with whatever is trending today.
- **The right token.** A pasted address always opens that token, whichever side of its pool it's on. A ticker opens the token most wallets are trading, which keeps out copies with made-up liquidity.
- **A seal over the whole report.** The Solana fingerprint covers every number, line of evidence, flag and paragraph. The badge reads the wallet and the time from Solana, not from the report.
- **Tests.** `npm test` checks all of this without a key or a network connection.

## Screenshots

| Overview: anomaly feed and narrative radar | Investigation: case file for $WIF |
|---|---|
| ![Overview](docs/screenshots/01-overview.png) | ![Investigation](docs/screenshots/02-investigation.png) |
| **Narrative Radar: where capital is rotating** | **Relationships: what moves together** |
| ![Narrative Radar](docs/screenshots/03-narrative-radar.png) | ![Relationships](docs/screenshots/04-relationships.png) |

*All market and onchain data shown is from the [CoinGecko API](https://www.coingecko.com/en/api).*

## Screens

| Screen | What it does |
|---|---|
| **Overview** | Global market state plus an *anomaly feed* that ranks trending Solana pools by how unusual their move is: price acceleration, volume acceleration and thin liquidity. |
| **Radar** | Narrative radar. Every CoinGecko sector is scored on 24h market-cap change, turnover and search attention. Open a sector to see which tokens are carrying it. |
| **Investigations** | Market event reconstruction. Give it any ticker, mint or pool and it finds the biggest move in the last 7 days, rebuilds what came before, during and after, and tests what could explain it. |
| **Relationships** | A correlation network across today's hottest Solana tokens and SOL. It shows clusters that move as a pack and "lone wolves" whose moves are token-specific. |
| **Reports** | Saved case files. Each one can be shared as a link or post for X, or anchored on Solana. |
| **Ask Intelligence** | The Market Detective: ask "why did $X move?" or "which narratives are attracting capital?" in plain language. |

## How Coingecko API is used

CoinGecko API is the product's only market data source. Every screen is built from it, and every panel that shows it carries a "Data: CoinGecko" credit.

| Feature | CoinGecko endpoints |
|---|---|
| Investigations (event reconstruction) | `/onchain/search/pools`, `/onchain/networks/solana/tokens/{mint}/pools`, `/onchain/networks/solana/pools/{pool}/ohlcv/hour`, `/onchain/networks/solana/pools/{pool}/trades`, `/onchain/networks/solana/tokens/{mint}/info` |
| Comparison with SOL and ten established tokens | `/coins/{id}/market_chart` (8 days, hourly) |
| Anomaly feed, Relationships graph | `/onchain/networks/solana/trending_pools` plus per-pool hourly OHLCV |
| Narrative Radar | `/coins/categories`, `/coins/markets?category=…`, `/search/trending` |
| Market overview | `/global`, `/search/trending` |

Responses are cached server-side (Next.js fetch cache, 1–30 min depending on the endpoint) to stay well inside rate limits. The comparison prices are shared between case files for 15 minutes, so opening another case takes 4 or 5 calls. The AI layer (Groq, OpenAI-compatible) only narrates the evidence computed from CoinGecko data and is told never to invent news or predict prices.

## How an investigation works

1. **Resolve:** a mint, pool, ticker or name becomes one token and its main pool. The case is always about the token that was asked for.
2. **Find the move:** one call brings two weeks of hourly candles for that token. The move is the largest run-up or drop between hourly closes in the last 7 days, and the week before shows what normal looks like. Under 5%, the app says there's nothing to investigate.
3. **Measure:** typical hourly volume before the move, the first big hour, a break out of the earlier range, the busiest hour, and what happened after.
4. **Compare:** what SOL and ten established Solana tokens did in the same hours, and how many of them had a bigger swing this week.
5. **Check:** the five checks below. If none fits, the case file says the market data doesn't explain the move.
6. **Narrate:** an LLM writes the story using *only* that evidence, including what was ruled out. If no AI key is set, a rule-based writer does it instead.

### The five checks

| Question | It fits when | Strong when |
|---|---|---|
| **Was it the wider market?** | SOL's move, at this token's usual sensitivity to it, or the middle one of the ten tokens accounts for 25% of the move | 60% |
| **Did a few wallets do most of the trading?** | The top 5 wallets made 60% of the volume. Only checked when the swap list covers at least half of what traded during the move | 80% |
| **Did it take much money?** | When the move began, a $1,000 trade shifted the price by 1%. Only worked out for x·y=k pools, where total liquidity gives the depth | 5% |
| **Was the pool brand new?** | It opened within 48 hours of the move starting | 12 hours |
| **Did volume rise first?** | The 6 hours before were twice as busy as usual, busier than 90% of earlier stretches, and the price held still | 3 times, 95% |

The ten tokens are JUP, RAY, JTO, PYTH, ORCA, BONK, WIF, POPCAT, MEW and FARTCOIN. They're fixed in [`lib/basket.ts`](lib/basket.ts). The thresholds are judgement calls, kept in one place at the top of [`lib/checks.ts`](lib/checks.ts).

### What it can't tell you

- **Who traded, most of the time.** A free CoinGecko key lists a pool's last 300 swaps from the past day. If the move is older or busier than that, the wallet check says it couldn't run.
- **Who is behind a wallet.** CoinGecko lists the address that signed each swap, which can be a market maker, a bot, or an app signing for its users.
- **Exact pool depth.** The money needed for a move is worked out from today's liquidity, and assumes nobody added or pulled any along the way.
- **Anything off-chain.** News, listings and posts aren't in the data.

## How Solana is used

- **Solana onchain data:** every investigation, the anomaly feed and the Relationships graph run on Solana DEX pools (Raydium, Orca, Meteora, Pumpswap…) through CoinGecko's onchain API, benchmarked against SOL.
- **Sealed reports:** a SHA-256 fingerprint of the whole case file is written to Solana (devnet) through the Memo program, signed by the user's wallet. Anyone who opens a shared report gets a live check: *Unchanged since 22 Dec, anchored by 7xKX…9fQ2*, or *Edited after it was anchored*. The seal shows that a report hasn't changed since that wallet anchored it. It doesn't show who wrote it, or that the numbers are right.
- **Wallet connect:** Phantom, Solflare and Backpack connect through Wallet Standard.

## Run it

```bash
cp .env.example .env.local   # add keys (all optional)
npm install
npm run dev
npm test                     # no keys or network needed
```

| Env | Purpose |
|---|---|
| `COINGECKO_API_KEY` / `COINGECKO_PLAN` | `demo` (free key) or `pro` (hackathon Analyst key) |
| `AI_BASE_URL` / `AI_API_KEY` / `AI_MODEL` | Any OpenAI-compatible endpoint (Groq, Gemini, OpenRouter free tiers). Leave the key empty to use the rule-based analyst. |
| `NEXT_PUBLIC_SOLANA_RPC` | Defaults to devnet |

Stack: Next.js 14 (App Router), TypeScript, Tailwind, Recharts, `@solana/web3.js`, Solana wallet adapter.

*Not financial advice. Explanations are possible, not proven, and come only from public market data.*

Market and onchain data by [CoinGecko API](https://www.coingecko.com/en/api). Every page carries a "Data: CoinGecko" credit on the panels that show it.
