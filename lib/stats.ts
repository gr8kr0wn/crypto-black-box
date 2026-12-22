export const median = (xs: number[]) => {
  const a = xs.filter((x) => Number.isFinite(x)).sort((x, y) => x - y);
  if (!a.length) return 0;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
};

export const mean = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);

export const stdev = (xs: number[]) => {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1));
};

export function returns(closes: number[]) {
  const r: number[] = [];
  for (let i = 1; i < closes.length; i++) {
    const a = closes[i - 1];
    const b = closes[i];
    r.push(a > 0 && b > 0 ? Math.log(b / a) : 0);
  }
  return r;
}

export function corr(a: number[], b: number[]) {
  const n = Math.min(a.length, b.length);
  if (n < 6) return 0;
  const x = a.slice(-n);
  const y = b.slice(-n);
  const mx = mean(x);
  const my = mean(y);
  let sxy = 0,
    sxx = 0,
    syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (x[i] - mx) * (y[i] - my);
    sxx += (x[i] - mx) ** 2;
    syy += (y[i] - my) ** 2;
  }
  if (sxx === 0 || syy === 0) return 0;
  return sxy / Math.sqrt(sxx * syy);
}

/** Align two series by timestamp, return paired closes. */
export function align(a: { t: number; c: number }[], b: { t: number; c: number }[]) {
  const mb = new Map(b.map((x) => [x.t, x.c]));
  const xa: number[] = [];
  const xb: number[] = [];
  for (const p of a) {
    const v = mb.get(p.t);
    if (v != null) {
      xa.push(p.c);
      xb.push(v);
    }
  }
  return [xa, xb] as const;
}

export const pct = (a: number, b: number) => (a > 0 ? (b / a - 1) * 100 : 0);
