"use client";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import type { Report } from "@/lib/types";
import { saveReport } from "@/lib/client-store";
import { pctf } from "@/lib/format";
import { PageHead } from "./ui";
import { CgBadge } from "./Attribution";

type Msg = { role: "user" | "assistant"; content: string; paras?: string[]; report?: Report; engine?: string; error?: boolean };

const SUGGEST = [
  "Which narratives are attracting capital right now?",
  "Why did $BONK move this week?",
  "What's moving on Solana today?",
  "Is $WIF moving with SOL or on its own?",
];

export default function AskChat() {
  const sp = useSearchParams();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const started = useRef(false);
  const end = useRef<HTMLDivElement>(null);

  async function send(text: string) {
    const question = text.trim();
    if (!question || busy) return;
    setQ("");
    const history = msgs.map((m) => ({ role: m.role, content: m.content }));
    setMsgs((m) => [...m, { role: "user", content: question }]);
    setBusy(true);
    try {
      const r = await fetch("/api/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question, history }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "failed");
      if (j.report) saveReport(j.report);
      setMsgs((m) => [...m, { role: "assistant", content: j.answer.join("\n\n"), paras: j.answer, report: j.report, engine: j.engine }]);
    } catch (e: any) {
      setMsgs((m) => [...m, { role: "assistant", content: "", paras: [`I couldn't finish that investigation: ${e.message}`], error: true }]);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    const initial = sp.get("q");
    if (initial && !started.current) {
      started.current = true;
      send(initial);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sp]);

  // The braces matter: newer browsers return a promise from scrollIntoView, and React would try to call it as a cleanup.
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs, busy]);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHead kicker="Ask Intelligence" title="The Market Detective" sub="Ask why something moved, or what the market is rotating into. Every answer comes from live CoinGecko data. No guesses, no predictions." />
      {msgs.length === 0 && (
        <div className="grid gap-2 sm:grid-cols-2">
          {SUGGEST.map((s) => (
            <button key={s} onClick={() => send(s)} className="panel p-4 text-left text-sm text-white/70 hover:border-signal/30">
              {s}
            </button>
          ))}
        </div>
      )}
      <div className="space-y-4">
        {msgs.map((m, i) =>
          m.role === "user" ? (
            <div key={i} className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-white/[0.07] px-4 py-2.5 text-sm text-white">
              {m.content}
            </div>
          ) : (
            <div key={i} className="panel p-5">
              <div className="mb-2 flex items-center justify-between"><div className="label text-signal/80">Black Box {m.error ? "" : m.engine === "rules" ? "· rule-based" : "· AI"}</div><CgBadge /></div>
              <div className={`space-y-3 text-[15px] leading-relaxed ${m.error ? "text-down" : "text-white/80"}`}>
                {m.paras?.map((p, k) => (
                  <p key={k}>{p}</p>
                ))}
              </div>
              {m.report && (
                <Link href={`/investigate/${m.report.token.mint}`} className="mt-4 flex items-center justify-between rounded-xl border border-signal/30 bg-signal/5 px-4 py-3 text-sm hover:bg-signal/10">
                  <span>
                    <span className="text-white">Full case file · ${m.report.token.symbol}</span>
                    <span className={`ml-2 font-mono ${m.report.move.pct >= 0 ? "up" : "down"}`}>
                      {pctf(m.report.move.pct, 0)} / {m.report.move.hours}h
                    </span>
                  </span>
                  <span className="text-signal">Open timeline →</span>
                </Link>
              )}
            </div>
          )
        )}
        {busy && <div className="panel scan p-5 font-mono text-sm text-white/40">Investigating…</div>}
        <div ref={end} />
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(q);
        }}
        className="sticky bottom-[104px] mt-6 flex gap-2 rounded-2xl border border-white/10 bg-ink-900/95 p-1.5 backdrop-blur focus-within:border-signal/50 lg:bottom-6"
      >
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Why did this token suddenly attract attention?" className="min-w-0 flex-1 bg-transparent px-3 text-sm text-white outline-none placeholder:text-white/30" />
        <button className="btn-primary" disabled={busy || !q.trim()}>
          Ask
        </button>
      </form>
    </div>
  );
}
