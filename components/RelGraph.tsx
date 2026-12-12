"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { Edge, Node } from "@/lib/radar";
import { pctf } from "@/lib/format";
import { CgBadge } from "./Attribution";

type Data = { nodes: Node[]; edges: Edge[]; matrix: number[][] };

export default function RelGraph() {
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | null>(null);

  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!err || attempt >= 4) return;
    const t = setTimeout(() => {
      setErr(null);
      setAttempt((a) => a + 1);
    }, 12000);
    return () => clearTimeout(t);
  }, [err, attempt]);

  useEffect(() => {
    fetch(`/api/relationships${attempt ? `?r=${attempt}` : ""}`)
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error);
        if ((j.nodes?.length ?? 0) < 5) throw new Error("Not enough tokens loaded yet");
        setD(j);
      })
      .catch((e) => setErr(e.message || "failed"));
  }, [attempt]);

  const layout = useMemo(() => {
    if (!d) return null;
    const n = d.nodes.length;
    const pos: Record<string, { x: number; y: number }> = {};
    // SOL at the center, tokens on a ring ordered by their correlation with SOL
    const solIdx = d.nodes.findIndex((x) => x.id === "SOL");
    const others = d.nodes.map((x, i) => ({ x, i })).filter((o) => o.x.id !== "SOL");
    if (solIdx >= 0) {
      pos.SOL = { x: 0, y: 0 };
      others.sort((a, b) => d.matrix[b.i][solIdx] - d.matrix[a.i][solIdx]);
    }
    others.forEach((o, k) => {
      const a = (k / others.length) * Math.PI * 2 - Math.PI / 2;
      const rr = solIdx >= 0 ? 190 - Math.max(0, d.matrix[o.i][solIdx]) * 80 : 180;
      pos[o.x.id] = { x: Math.cos(a) * rr, y: Math.sin(a) * rr };
    });
    return { pos, n };
  }, [d]);

  const clusters = useMemo(() => {
    if (!d) return [];
    // simple union-find on strong positive edges
    const parent: Record<string, string> = {};
    const find = (x: string): string => (parent[x] === x ? x : (parent[x] = find(parent[x])));
    d.nodes.forEach((n) => (parent[n.id] = n.id));
    d.edges.filter((e) => e.r >= 0.5 && e.a !== "SOL" && e.b !== "SOL").forEach((e) => (parent[find(e.a)] = find(e.b)));
    const groups: Record<string, Node[]> = {};
    d.nodes.filter((n) => n.id !== "SOL").forEach((n) => (groups[find(n.id)] ||= []).push(n));
    return Object.values(groups).filter((g) => g.length > 1).sort((a, b) => b.length - a.length);
  }, [d]);

  if (err)
    return (
      <div className="panel scan p-5 font-mono text-sm text-white/50">
        {attempt < 4 ? "Live data is busy. Retrying the correlation scan shortly…" : "Live data is still busy. Refresh the page in a minute."}
      </div>
    );
  if (!d || !layout)
    return (
      <div className="panel scan grid h-[420px] place-items-center font-mono text-sm text-white/40">Correlating hourly returns across trending pools…</div>
    );

  const solIdx = d.nodes.findIndex((x) => x.id === "SOL");
  const loners = solIdx >= 0 ? d.nodes.filter((n, i) => n.id !== "SOL" && Math.abs(d.matrix[i][solIdx]) < 0.2) : [];

  return (
    <div className="grid gap-5 xl:grid-cols-5">
      <section className="panel xl:col-span-3">
        <div className="panel-head flex-wrap gap-1">
          <span>Correlation network</span>
          <span className="flex items-center gap-3"><span className="normal-case tracking-normal text-white/30">gold = together · red = opposite</span><CgBadge /></span>
        </div>
        <svg viewBox="-245 -235 490 470" className="mx-auto aspect-square max-h-[480px] w-full">
          {d.edges.map((e, i) => {
            const a = layout.pos[e.a];
            const b = layout.pos[e.b];
            if (!a || !b) return null;
            const dim = focus && e.a !== focus && e.b !== focus;
            return (
              <line
                key={i}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={e.r > 0 ? "#f5b83d" : "#ff5c7a"}
                strokeOpacity={dim ? 0.04 : Math.min(0.9, Math.abs(e.r))}
                strokeWidth={Math.abs(e.r) * 3}
              />
            );
          })}
          {d.nodes.map((n) => {
            const p = layout.pos[n.id];
            const dim = focus && focus !== n.id && !d.edges.some((e) => (e.a === focus && e.b === n.id) || (e.b === focus && e.a === n.id));
            const r = n.id === "SOL" ? 28 : 21;
            return (
              <g key={n.id} transform={`translate(${p.x},${p.y})`} opacity={dim ? 0.25 : 1} onMouseEnter={() => setFocus(n.id)} onMouseLeave={() => setFocus(null)} className="cursor-pointer">
                <circle r={r} fill="#0e131b" stroke={n.id === "SOL" ? "#5ee7ff" : n.change24 >= 0 ? "#3ddc97" : "#ff5c7a"} strokeWidth={1.5} />
                <text textAnchor="middle" y={4} fontSize={n.id === "SOL" ? 14 : 11} fill="white" fontFamily="var(--font-mono)">
                  {n.symbol.length > 6 ? n.symbol.slice(0, 5) + "…" : n.symbol}
                </text>
                <text textAnchor="middle" y={r + 14} fontSize={11} fill={n.change24 >= 0 ? "#3ddc97" : "#ff5c7a"} fontFamily="var(--font-mono)">
                  {pctf(n.change24, 0)}
                </text>
              </g>
            );
          })}
        </svg>
      </section>

      <div className="min-w-0 space-y-5 xl:col-span-2">
        <section className="panel">
          <div className="panel-head">Clusters (move as a pack)</div>
          <div className="space-y-2 px-5 pb-5 text-sm">
            {clusters.length === 0 && <p className="text-white/50">No tight clusters right now. Each token is mostly running its own story.</p>}
            {clusters.map((g, i) => (
              <div key={i} className="rounded-xl border border-white/[0.06] bg-ink-850 p-3">
                <div className="label mb-1">Cluster {i + 1}</div>
                <div className="flex flex-wrap gap-1.5">
                  {g.map((n) => (
                    <Link key={n.id} href={`/investigate/${n.id}`} className="chip hover:border-white/30">
                      ${n.symbol}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
        <section className="panel">
          <div className="panel-head">Lone wolves (decoupled from SOL)</div>
          <div className="px-5 pb-5 text-sm">
            {loners.length === 0 ? (
              <p className="text-white/50">Everything is tracking SOL to some degree.</p>
            ) : (
              <>
                <p className="mb-2 text-white/50">These don&apos;t track SOL at all, so something specific to the token is driving them. Worth investigating.</p>
                <div className="flex flex-wrap gap-1.5">
                  {loners.map((n) => (
                    <Link key={n.id} href={`/investigate/${n.id}`} className="chip border-signal/30 text-signal hover:bg-signal/10">
                      ${n.symbol} →
                    </Link>
                  ))}
                </div>
              </>
            )}
          </div>
        </section>
        <section className="panel overflow-x-auto">
          <div className="panel-head"><span>Matrix</span><CgBadge /></div>
          <table className="mx-5 mb-5 font-mono text-[9px]">
            <thead>
              <tr>
                <th />
                {d.nodes.map((n) => (
                  <th key={n.id} className="px-0.5 pb-1 font-normal text-white/40" style={{ writingMode: "vertical-rl" }}>
                    {n.symbol.slice(0, 6)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {d.matrix.map((row, i) => (
                <tr key={i}>
                  <td className="pr-1 text-right text-white/40">{d.nodes[i].symbol.slice(0, 6)}</td>
                  {row.map((v, j) => (
                    <td key={j} title={v.toFixed(2)} className="h-5 w-5" style={{ background: v >= 0 ? `rgba(245,184,61,${Math.abs(v) * 0.85})` : `rgba(255,92,122,${Math.abs(v) * 0.85})` }} />
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}
