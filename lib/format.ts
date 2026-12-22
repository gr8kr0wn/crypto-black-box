export function usd(n: number | null | undefined, digits = 2): string {
  if (n == null || !Number.isFinite(n)) return "—";
  const a = Math.abs(n);
  if (a >= 1e12) return `$${(n / 1e12).toFixed(2)}T`;
  if (a >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (a >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  if (a === 0) return "$0";
  if (a < 0.0001) return `$${n.toPrecision(3)}`;
  if (a < 1) return `$${n.toFixed(Math.max(digits, 4))}`;
  return `$${n.toFixed(digits)}`;
}

export function price(n: number): string {
  if (!Number.isFinite(n) || n === 0) return "—";
  if (n >= 1) return `$${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  return `$${n.toPrecision(4)}`;
}

export function pctf(n: number, digits = 1): string {
  if (!Number.isFinite(n)) return "—";
  return `${n > 0 ? "+" : ""}${n.toFixed(digits)}%`;
}

/** Money for estimates: two figures, no false precision. */
export function roughUsd(n: number): string {
  if (!(n > 0)) return "$0";
  const step = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1);
  const r = Math.round(n / step) * step;
  const short = (x: number) => String(+x.toPrecision(2));
  if (r >= 1e9) return `$${short(r / 1e9)}B`;
  if (r >= 1e6) return `$${short(r / 1e6)}M`;
  if (r >= 1e3) return `$${short(r / 1e3)}K`;
  return `$${r}`;
}

/** A typical hour under this counts as this much, so a pool that was asleep doesn't turn every trade into a huge multiple. */
export const MIN_TYPICAL_USD = 50;
export const typicalUsd = (n: number) => (n <= MIN_TYPICAL_USD ? `under $${MIN_TYPICAL_USD}` : usd(n));

/** How many times bigger: 4.2×, 86×, over 11,000×. */
export function times(x: number): string {
  if (x >= 1000) return `over ${(Math.floor(x / 1000) * 1000).toLocaleString("en-US")}×`;
  return `${x >= 100 ? Math.round(x) : x.toFixed(1)}×`;
}

/** A length of time in plain words: 40 minutes, 3.6 hours, 6 days. */
export function hrs(h: number): string {
  if (h < 1) {
    const m = Math.max(1, Math.round(h * 60));
    return `${m} minute${m === 1 ? "" : "s"}`;
  }
  if (h >= 72) return `${Math.round(h / 24)} days`;
  const x = h < 10 ? +h.toFixed(1) : Math.round(h);
  return `${x} hour${x === 1 ? "" : "s"}`;
}

export function ago(t: number | string | null): string {
  if (!t) return "—";
  const ms = Date.now() - new Date(t).getTime();
  const h = ms / 3.6e6;
  if (h < 1) return `${Math.max(1, Math.round(ms / 60000))}m ago`;
  if (h < 48) return `${Math.round(h)}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

export function when(t: number): string {
  return new Date(t).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  }) + " UTC";
}

export const short = (s: string, n = 4) => (s && s.length > n * 2 + 1 ? `${s.slice(0, n)}…${s.slice(-n)}` : s);
