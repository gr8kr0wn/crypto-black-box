"use client";
import { useEffect, useState } from "react";
import EventChart from "./EventChart";
import { ProofBadge, ProveButton } from "./Proof";
import { SavedReport, saveReport, shareUrl } from "@/lib/client-store";
import { pctf, price, usd, when, short } from "@/lib/format";
import Link from "next/link";
import { CgBadge } from "./Attribution";

const SEV: Record<string, string> = { info: "bg-white/30", signal: "bg-cyan-glow", alert: "bg-signal" };
const CONF: Record<string, string> = { high: "text-up border-up/30", medium: "text-signal border-signal/30", low: "text-white/50 border-white/15" };

export default function ReportView({ initial, saved = false }: { initial: SavedReport; saved?: boolean }) {
  const [r, setR] = useState<SavedReport>(initial);
  const [isSaved, setSaved] = useState(saved);
  const [copied, setCopied] = useState<string | null>(null);
  useEffect(() => setR(initial), [initial]);

  const m = r.metrics;
  const up = r.move.direction === "up";

  function persist(next: SavedReport) {
    setR(next);
    saveReport(next);
    setSaved(true);
  }

  async function copy(kind: "link" | "x") {
    const url = shareUrl(r);
    const text =
      kind === "link"
        ? url
        : `🔍 BLACK BOX REPORT · $${r.token.symbol}\n\n${r.narrative.headline}\n\n${r.hypotheses
            .slice(0, 3)
            .map((h) => `▸ ${h.title} (${h.confidence})`)
            .join("\n")}\n\nFull timeline ↓\n${url}\n\nData: @coingecko API`;
    await navigator.clipboard.writeText(text);
    if (!isSaved) persist(r);
    setCopied(kind);
    setTimeout(() => setCopied(null), 1800);
  }

  return (
    <article className="space-y-5">
      {/* Header */}
      <section className="panel grid-bg overflow-hidden p-5 sm:p-7">
        <div className="flex flex-wrap items-center gap-2">
          <span className="chip border-signal/40 text-signal">CASE FILE · {r.id.toUpperCase()}</span>
          <span className="chip text-white/50">{when(r.createdAt)}</span>
          <span className="chip text-white/50">{r.narrative.engine === "ai" ? `AI · ${r.narrative.model}` : "Rule-based analyst"}</span>
          <ProofBadge report={r} />
        </div>
        <div className="mt-5 flex items-start gap-4">
          {r.token.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={r.token.image} alt="" className="h-12 w-12 rounded-full border border-white/10" />
          ) : (
            <div className="grid h-12 w-12 place-items-center rounded-full border border-white/10 bg-ink-800 font-mono text-sm">{r.token.symbol.slice(0, 3)}</div>
          )}
          <div className="min-w-0">
            <div className="font-mono text-xs text-white/40">
              ${r.token.symbol} · {r.token.name} · {r.pool.dex} · <span title={r.token.mint}>{short(r.token.mint, 4)}</span>
            </div>
            <h1 className="mt-1 text-2xl font-semibold leading-tight text-white sm:text-3xl">{r.narrative.headline}</h1>
            <p className="mt-2 max-w-3xl text-[15px] leading-relaxed text-white/65">{r.narrative.summary}</p>
          </div>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="The move" value={pctf(r.move.pct, 0)} tone={up ? "up" : "down"} sub={`${r.move.hours}h · ${price(r.move.fromPrice)} → ${price(r.move.toPrice)}`} />
          <Stat label="Volume vs baseline" value={`${m.volMultiple.toFixed(1)}×`} sub={`peak ${usd(m.peakHourlyVol)}/h`} />
          <Stat label="SOL in same window" value={pctf(m.solChangeDuringMove)} sub={`corr ${m.corrWithSol.toFixed(2)}`} />
          <Stat label="Since extreme" value={pctf(r.move.retraceFromExtremePct, 0)} tone={r.move.retraceFromExtremePct >= 0 ? "up" : "down"} sub={`now ${price(r.pool.priceUsd)}`} />
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          {!isSaved && (
            <button className="btn-primary" onClick={() => persist(r)}>
              Save to Reports
            </button>
          )}
          <button className="btn-ghost" onClick={() => copy("link")}>{copied === "link" ? "Link copied ✓" : "Copy share link"}</button>
          <button className="btn-ghost" onClick={() => copy("x")}>{copied === "x" ? "Copied ✓" : "Copy post for X"}</button>
          <ProveButton report={r} onProof={(proof) => persist({ ...r, proof })} />
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-5">
        {/* Chart + story */}
        <section className="panel xl:col-span-3">
          <div className="panel-head">
            <span>Event reconstruction · 7d hourly</span>
            <span className="flex items-center gap-3"><span className="normal-case tracking-normal text-white/30">shaded = the move</span><CgBadge /></span>
          </div>
          <div className="px-2 pb-3">
            <EventChart r={r} />
          </div>
          <div className="space-y-3 border-t border-white/[0.06] px-5 py-5 text-[15px] leading-relaxed text-white/75">
            <div className="label">The story</div>
            {r.narrative.story.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
        </section>

        {/* Timeline */}
        <section className="panel xl:col-span-2">
          <div className="panel-head"><span>Timeline</span><CgBadge /></div>
          <ol className="relative mx-5 mb-5 border-l border-white/10">
            {r.timeline.map((e, i) => (
              <li key={i} className="relative pb-4 pl-5 last:pb-0">
                <span className={`absolute -left-[5px] top-1.5 h-2.5 w-2.5 rounded-full ${SEV[e.severity]} ${e.severity === "alert" ? "shadow-[0_0_12px_rgba(245,184,61,0.8)]" : ""}`} />
                <div className="font-mono text-[10px] text-white/35">{e.kind === "now" ? "NOW" : when(e.t)}</div>
                <div className="text-sm font-medium text-white">{e.title}</div>
                <div className="text-[13px] text-white/50">{e.detail}</div>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <section className="panel lg:col-span-2">
          <div className="panel-head">
            <span>Possible explanations</span>
            <span className="normal-case tracking-normal text-white/30">ranked by evidence</span>
          </div>
          <div className="grid gap-3 px-5 pb-5 sm:grid-cols-2">
            {r.hypotheses.length === 0 && <p className="text-sm text-white/50">No single explanation stands out. The move looks like ordinary noise.</p>}
            {r.hypotheses.map((h) => (
              <div key={h.id} className="rounded-xl border border-white/[0.06] bg-ink-850 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-medium text-white">{h.title}</div>
                  <span className={`chip ${CONF[h.confidence]}`}>{h.confidence}</span>
                </div>
                <div className="mt-2 h-1 rounded bg-white/5">
                  <div className="h-1 rounded bg-signal" style={{ width: `${Math.round(h.score * 100)}%` }} />
                </div>
                <ul className="mt-3 space-y-1 text-[13px] text-white/55">
                  {h.evidence.map((e, i) => (
                    <li key={i}>▸ {e}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <section className="min-w-0 space-y-5">
          <div className="panel">
            <div className="panel-head"><span>Evidence locker</span><CgBadge /></div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 px-5 pb-5 text-sm">
              <Kv k="24h volume" v={usd(m.volume24)} />
              <Kv k="Liquidity" v={usd(r.pool.liquidity)} />
              <Kv k="Vol / liquidity" v={`${m.volToLiquidity.toFixed(1)}×`} />
              <Kv k="FDV" v={usd(r.pool.fdv)} />
              <Kv k="Buy share" v={m.buyShare24 != null ? `${m.buyShare24.toFixed(0)}%` : "—"} />
              <Kv k="Traders (recent)" v={m.uniqueTraders != null ? String(m.uniqueTraders) : "—"} />
              <Kv k="Top-5 wallet share" v={m.topWalletShare != null ? `${m.topWalletShare.toFixed(0)}%` : "—"} />
              <Kv k="Holders" v={m.holders != null ? m.holders.toLocaleString() : "—"} />
              <Kv k="Top-10 holders" v={m.top10Pct != null ? `${m.top10Pct.toFixed(0)}%` : "—"} />
              <Kv k="Volume lead" v={m.leadHours ? `${m.leadHours}h` : "none"} />
            </dl>
          </div>
          {r.flags.length > 0 && (
            <div className="panel">
              <div className="panel-head">Risk flags</div>
              <ul className="space-y-2 px-5 pb-5 text-sm">
                {r.flags.map((f, i) => (
                  <li key={i} className="flex gap-2">
                    <span className={f.level === "risk" ? "text-down" : "text-signal"}>▲</span>
                    <span>
                      <span className="text-white">{f.title}.</span> <span className="text-white/50">{f.detail}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {r.coMovers.length > 0 && (
            <div className="panel">
              <div className="panel-head">Moving together</div>
              <div className="flex flex-wrap gap-2 px-5 pb-5">
                {r.coMovers.map((c) => (
                  <Link key={c.pool} href={`/investigate/${c.pool}`} className="chip hover:border-white/30">
                    ${c.symbol} <span className={c.change >= 0 ? "up" : "down"}>{pctf(c.change, 0)}</span>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      <section className="panel p-5">
        <div className="label mb-2">Open questions the data can&apos;t answer</div>
        <ul className="space-y-1 text-sm text-white/60">
          {r.narrative.openQuestions.map((q, i) => (
            <li key={i}>? {q}</li>
          ))}
        </ul>
        <p className="mt-4 text-[11px] text-white/30">{r.disclaimer}</p>
      </section>
    </article>
  );
}

function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "up" | "down" }) {
  return (
    <div className="rounded-xl border border-white/[0.06] bg-ink-850/80 p-3">
      <div className="label">{label}</div>
      <div className={`mt-1 font-mono text-xl ${tone ?? "text-white"}`}>{value}</div>
      {sub && <div className="mt-0.5 font-mono text-[11px] text-white/35">{sub}</div>}
    </div>
  );
}

function Kv({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <dt className="label">{k}</dt>
      <dd className="font-mono text-white/85">{v}</dd>
    </div>
  );
}
