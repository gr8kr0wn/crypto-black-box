"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

/** Single box: a ticker/mint goes straight to an investigation, a sentence goes to Ask Intelligence. */
export default function AskBar({ placeholder }: { placeholder?: string }) {
  const [q, setQ] = useState("");
  const router = useRouter();
  function go(e: React.FormEvent) {
    e.preventDefault();
    const v = q.trim();
    if (!v) return;
    const isLookup = !/\s/.test(v.replace(/^\$/, "")) || /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(v);
    router.push(isLookup ? `/investigate/${encodeURIComponent(v.replace(/^\$/, ""))}` : `/ask?q=${encodeURIComponent(v)}`);
  }
  return (
    <form onSubmit={go} className="flex gap-2 rounded-2xl border border-white/10 bg-ink-950/70 p-1.5 focus-within:border-signal/50">
      <span className="grid w-9 place-items-center text-signal">⌖</span>
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={placeholder ?? "Ticker, mint, or question"}
        className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-white/30"
      />
      <button className="btn-primary px-4 py-2">Investigate</button>
    </form>
  );
}
