export type Severity = "info" | "signal" | "alert";

export type TimelineEvent = {
  t: number;
  kind:
    | "launch"
    | "baseline"
    | "precursor"
    | "ignition"
    | "volume_spike"
    | "breakout"
    | "peak_hour"
    | "peak"
    | "trough"
    | "whale"
    | "retrace"
    | "now";
  title: string;
  detail: string;
  severity: Severity;
};

/** An explanation that fits the evidence. */
export type Hypothesis = {
  id: string;
  title: string;
  /** How it reads in a headline. */
  short?: string;
  /** "strong" or "partial". Version 1 reports used low, medium and high. */
  confidence: "strong" | "partial" | "low" | "medium" | "high";
  /** Version 1 only. */
  score?: number;
  evidence: string[];
  /** The ordinary reading of the same evidence. */
  caveat?: string;
};

/** A check that didn't fit, or couldn't run, and why. */
export type CheckNote = { id: string; title: string; reason: string };

export type Flag = { title: string; detail: string; level: "warn" | "risk" };

export type Narrative = {
  headline: string;
  summary: string;
  story: string[];
  openQuestions: string[];
  engine: "ai" | "rules";
  model?: string;
};

export type Report = {
  /** 2 since the checks were rebuilt. Shared links and saved files made before that are 1. */
  v: 1 | 2;
  id: string;
  createdAt: number;
  network: "solana";
  token: {
    name: string;
    symbol: string;
    mint: string;
    image: string | null;
    categories: string[];
  };
  pool: {
    address: string;
    name: string;
    dex: string;
    createdAt: string | null;
    liquidity: number;
    fdv: number | null;
    marketCap: number | null;
    priceUsd: number;
  };
  move: {
    direction: "up" | "down";
    pct: number;
    startT: number;
    endT: number;
    hours: number;
    fromPrice: number;
    toPrice: number;
    retraceFromExtremePct: number;
  };
  metrics: {
    change24: number;
    volume24: number;
    baselineHourlyVol: number;
    /** False when there was too little trading before the move to say what a normal hour looks like. The baseline then comes from the hours after it, and isn't shown. */
    hasBefore?: boolean;
    peakHourlyVol: number;
    volMultiple: number;
    solChangeDuringMove: number | null;
    /** The middle change among the comparison tokens, in the same hours as the move. */
    peerChangeDuringMove?: number | null;
    /** Volume in the 6 hours before the move, against a typical 6 hours. */
    volBeforeMultiple?: number | null;
    /** Buys as a share of all swaps in the last 24 hours. */
    buyShare24: number | null;
    buyers24?: number | null;
    sellers24?: number | null;
    /** Who is in CoinGecko's swap list, and how many hours that list covers. */
    swaps?: { swaps: number; wallets: number; hours: number; top5: number } | null;
    volToLiquidity: number;
    // Version 1 only
    precursorVolMultiple?: number;
    leadHours?: number | null;
    corrWithSol?: number;
    uniqueTraders?: number | null;
    topWalletShare?: number | null;
    holders: number | null;
    top10Pct: number | null;
  };
  timeline: TimelineEvent[];
  hypotheses: Hypothesis[];
  ruledOut?: CheckNote[];
  unchecked?: CheckNote[];
  /** How many comparison tokens had a smaller biggest swing over the same week. */
  unusual?: { bigger: number; of: number } | null;
  /** What the comparison tokens did in the same hours as the move. */
  peers?: { symbol: string; mint: string; change: number }[];
  /** Set when the search didn't match a token name or ticker exactly. */
  closestTo?: string;
  flags: Flag[];
  series: { t: number; c: number; v: number }[];
  narrative: Narrative;
  /** Set once the price series has been thinned for a share link. */
  slim?: true;
  // Version 1 only
  coMovers?: { symbol: string; name: string; pool: string; change: number }[];
  sol?: { t: number; c: number }[];
  disclaimer: string;
};
