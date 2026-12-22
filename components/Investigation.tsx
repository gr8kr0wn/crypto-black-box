"use client";
import { useEffect, useState } from "react";
import ReportView from "./ReportView";
import type { Report } from "@/lib/types";
import Link from "next/link";

const STEPS = [
  "Locating the most liquid Solana pool…",
  "Pulling 7 days of hourly candles…",
  "Measuring the volume baseline…",
  "Finding the move and its ignition point…",
  "Reading recent swaps and wallet concentration…",
  "Benchmarking against SOL…",
  "Comparing with ten other Solana tokens…",
  "Writing the case file…",
];

export default function Investigation({ q }: { q: string }) {
  const [report, setReport] = useState<Report | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [step, setStep] = useState(0);

  useEffect(() => {
    let alive = true;
    setReport(null);
    setErr(null);
    setStep(0);
    const iv = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 900);
    fetch(`/api/investigate?q=${encodeURIComponent(q)}`)
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || "Investigation failed");
        return j;
      })
      .then((j) => alive && setReport(j))
      .catch((e) => alive && setErr(e.message))
      .finally(() => clearInterval(iv));
    return () => {
      alive = false;
      clearInterval(iv);
    };
  }, [q]);

  if (err)
    return (
      <div className="panel mx-auto max-w-xl p-6 text-center">
        <div className="label text-down">Case closed: no evidence</div>
        <p className="mt-2 text-white/70">{err}</p>
        <p className="mt-1 text-xs text-white/35">If it says rate limit, the free CoinGecko tier needs a minute to cool down.</p>
        <Link href="/investigate" className="btn-ghost mt-4">
          ← Back to investigations
        </Link>
      </div>
    );

  if (!report)
    return (
      <div className="panel scan mx-auto max-w-xl p-6">
        <div className="label text-signal">Opening case · {q.length > 20 ? q.slice(0, 8) + "…" + q.slice(-6) : q}</div>
        <ul className="mt-4 space-y-2 font-mono text-sm">
          {STEPS.map((s, i) => (
            <li key={s} className={i < step ? "text-white/40" : i === step ? "text-white" : "text-white/15"}>
              {i < step ? "✓" : i === step ? "›" : "·"} {s}
            </li>
          ))}
        </ul>
      </div>
    );

  return <ReportView initial={report} />;
}
