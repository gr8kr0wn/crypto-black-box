"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** Shown while live data is briefly rate-limited: retries quietly instead of showing a dead error. */
export default function Retrying({ every = 15 }: { every?: number }) {
  const router = useRouter();
  const [n, setN] = useState(every);
  useEffect(() => {
    const t = setInterval(() => setN((x) => (x <= 1 ? (router.refresh(), every) : x - 1)), 1000);
    return () => clearInterval(t);
  }, [router, every]);
  return (
    <div className="scan rounded-xl border border-white/[0.06] p-4 font-mono text-xs text-white/45">
      Live Solana data is busy. Retrying in {n}s…
    </div>
  );
}
