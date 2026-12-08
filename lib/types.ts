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

export type Hypothesis = {
  id: string;
  title: string;
  confidence: "low" | "medium" | "high";
  score: number;
  evidence: string[];
};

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
  v: 1;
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
    fdv: number;
    marketCap: number;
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
    peakHourlyVol: number;
    volMultiple: number;
    precursorVolMultiple: number;
    leadHours: number | null;
    solChangeDuringMove: number;
    corrWithSol: number;
    buyShare24: number | null;
    uniqueTraders: number | null;
    topWalletShare: number | null;
    volToLiquidity: number;
    holders: number | null;
    top10Pct: number | null;
  };
  timeline: TimelineEvent[];
  hypotheses: Hypothesis[];
  flags: Flag[];
  coMovers: { symbol: string; name: string; pool: string; change: number }[];
  series: { t: number; c: number; v: number }[];
  sol: { t: number; c: number }[];
  narrative: Narrative;
  disclaimer: string;
};
