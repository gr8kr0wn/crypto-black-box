import { marketChart } from "./cg";
import type { Obs, Peer } from "./checks";

/**
 * The yardstick: ten established Solana tokens, five DeFi names and five memecoins, picked by hand.
 * They answer "did everything move?" and "is a swing this big unusual?". The list is fixed on purpose.
 * Comparing with today's top movers instead would make almost any token look like part of a trend.
 */
export const BASKET = [
  { id: "jupiter-exchange-solana", symbol: "JUP", mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN" },
  { id: "raydium", symbol: "RAY", mint: "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R" },
  { id: "jito-governance-token", symbol: "JTO", mint: "jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL" },
  { id: "pyth-network", symbol: "PYTH", mint: "HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3" },
  { id: "orca", symbol: "ORCA", mint: "orcaEKTdK7LKz57vaAYr9QeNsVEPfiu6QeMU1kektZE" },
  { id: "bonk", symbol: "BONK", mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263" },
  { id: "dogwifcoin", symbol: "WIF", mint: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm" },
  { id: "popcat", symbol: "POPCAT", mint: "7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr" },
  { id: "cat-in-a-dogs-world", symbol: "MEW", mint: "MEW1gQWJ3nEXg2qgERiKu7FAFj79PHvQVREQUzScPP5" },
  { id: "fartcoin", symbol: "FARTCOIN", mint: "9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump" },
];

/** Hourly prices for SOL and the ten, leaving out the token under investigation. A day more than the week, so they reach back to the first hour a move can start. */
export async function yardstick(except: string): Promise<{ sol: Obs[]; peers: Peer[] }> {
  const prices = (id: string) => marketChart(id, 8).catch(() => [] as Obs[]);
  const [sol, ...rest] = await Promise.all([prices("solana"), ...BASKET.map((b) => prices(b.id))]);
  return { sol, peers: BASKET.map((b, i) => ({ symbol: b.symbol, mint: b.mint, obs: rest[i] })).filter((p) => p.mint !== except && p.obs.length > 24) };
}
