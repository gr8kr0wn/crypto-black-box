# THE CRYPTO BLACK BOX

> [!NOTE]
> **This branch, `post-submission-fixes`, was made after the hackathon deadline and is not part of the entry.**
> The submitted version is [`main`](https://github.com/gr8kr0wn/crypto-black-box/tree/main), unchanged since 12 December 2026 (commit `e8a1557`). It is also what runs on the live site.

**Every pump has a history. Every trend has a beginning.**

*Don't just watch the market. Understand what's moving it.*

The Crypto Black Box does market forensics for Solana. It doesn't stop at "this token is up 40%". It investigates the move: it rebuilds the timeline, measures what changed first, checks who was trading and what moved alongside it, then writes a case file you can share and verify.

**▶ Demo video (75s):** [demo/Crypto-Black-Box-demo.mp4](demo/Crypto-Black-Box-demo.mp4) · **Live app:** https://crypto-black-box-zeta.vercel.app

Built for **Long Tail: a CoinGecko API Hackathon on Solana** (Superteam × CoinGecko API). Track: **Analytics, Data & Media**.

> The Black Box doesn't predict the future. It explains the present by investigating the past.

## Screenshots

| Overview: anomaly feed and narrative radar | Investigation: AI case file for $WIF |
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
| **Investigations** | Market event reconstruction. Give it any ticker, mint or pool and it finds the biggest move in the last 7 days, then rebuilds what came before, during and after. |
| **Relationships** | A correlation network across today's hottest Solana tokens and SOL. It shows clusters that move as a pack and "lone wolves" whose moves are token-specific. |
| **Reports** | Saved case files. Each one can be shared as a link or post for X, or anchored on Solana. |
| **Ask Intelligence** | The Market Detective: ask "why did $X move?" or "which narratives are attracting capital?" in plain language. |

## How Coingecko API is used

CoinGecko API is the product's only market data source. Every screen is built from it, and every panel that shows it carries a "Data: CoinGecko" credit.

| Feature | CoinGecko endpoints |
|---|---|
| Investigations (event reconstruction) | `/onchain/search/pools`, `/onchain/networks/solana/tokens/{mint}/pools`, `/onchain/networks/solana/pools/{pool}/ohlcv/hour`, `/onchain/networks/solana/pools/{pool}/trades`, `/onchain/networks/solana/tokens/{mint}/info` |
| Benchmark against SOL | SOL/USDC pool OHLCV (`/onchain/.../ohlcv/hour`) |
| Anomaly feed, co-movers, Relationships graph | `/onchain/networks/solana/trending_pools` plus per-pool hourly OHLCV |
| Narrative Radar | `/coins/categories`, `/coins/markets?category=…`, `/search/trending` |
| Market overview | `/global`, `/search/trending` |

Responses are cached server-side (Next.js fetch cache, 1–30 min depending on the endpoint) to stay well inside rate limits. The AI layer (Groq, OpenAI-compatible) only narrates the evidence computed from CoinGecko data and is told never to invent news or predict prices.

## How an investigation works

1. **Resolve:** a ticker, mint or pool resolves to the most liquid Solana pool (`/onchain/search/pools`, `/onchain/networks/solana/tokens/{mint}/pools`).
2. **Reconstruct:** 7 days of hourly OHLCV (`/pools/{pool}/ohlcv/hour`) are used to find the largest trough-to-peak (or peak-to-trough) move.
3. **Measure:** a volume baseline, *precursor* volume (did activity build before price moved, and how many hours early?), the ignition candle, a range breakout, the strongest hour and the retrace.
4. **Benchmark:** the move is compared against SOL/USDC (hourly return correlation, and SOL's change over the same window).
5. **Participation:** recent swaps (`/pools/{pool}/trades`) give buy share, unique traders, top-5 wallet concentration and whale trades.
6. **Context:** token info (holders, top-10 %, mint/freeze authority) and co-moving trending pools.
7. **Explain:** each possible explanation is scored against the evidence (*new-listing momentum, volume before price, a few wallets driving the flow, broad participation, riding SOL, a token-specific catalyst, wider rotation, thin liquidity, distribution*).
8. **Narrate:** an LLM writes the story using *only* that evidence. If no AI key is set, a rule-based analyst writes it instead.

## How Solana is used

- **Solana onchain data:** every investigation, the anomaly feed and the Relationships graph run on Solana DEX pools (Raydium, Orca, Meteora, Pumpswap…) through CoinGecko's onchain API, benchmarked against SOL.
- **Verifiable reports:** a case file's SHA-256 fingerprint is written to Solana (devnet) through the Memo program, signed by the user's wallet. Anyone who opens a shared report gets a live check: *Verified on Solana*, or *Proof mismatch: report was altered*.
- **Wallet connect:** Phantom, Solflare and Backpack connect through Wallet Standard.

## Run it

```bash
cp .env.example .env.local   # add keys (all optional)
npm install
npm run dev
```

| Env | Purpose |
|---|---|
| `COINGECKO_API_KEY` / `COINGECKO_PLAN` | `demo` (free key) or `pro` (hackathon Analyst key) |
| `AI_BASE_URL` / `AI_API_KEY` / `AI_MODEL` | Any OpenAI-compatible endpoint (Groq, Gemini, OpenRouter free tiers). Leave the key empty to use the rule-based analyst. |
| `NEXT_PUBLIC_SOLANA_RPC` | Defaults to devnet |

Stack: Next.js 14 (App Router), TypeScript, Tailwind, Recharts, `@solana/web3.js`, Solana wallet adapter.

*Not financial advice. Explanations are possible, not proven, and come only from public market data.*

Market and onchain data by [CoinGecko API](https://www.coingecko.com/en/api). Every page carries a "Data: CoinGecko" credit on the panels that show it.
