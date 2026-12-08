"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { PageHead, TokenIcon } from "@/components/ui";
import { SavedReport, deleteReport, loadReports, shareUrl } from "@/lib/client-store";
import { pctf, when } from "@/lib/format";

export default function ReportsPage() {
  const [list, setList] = useState<SavedReport[] | null>(null);
  useEffect(() => setList(loadReports()), []);

  return (
    <>
      <PageHead kicker="Intelligence reports" title="Your case files" sub="Saved investigations stay in this browser. Share one with a link, or anchor its fingerprint on Solana so anyone can check it hasn't been edited." />
      {list && list.length === 0 && (
        <div className="panel p-8 text-center">
          <p className="text-white/60">No case files yet.</p>
          <Link href="/investigate" className="btn-primary mt-4">
            Open your first investigation
          </Link>
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {(list || []).map((r) => (
          <div key={r.id} className="panel flex flex-col p-5">
            <div className="flex items-center gap-3">
              <TokenIcon src={r.token.image} sym={r.token.symbol} size={32} />
              <div className="min-w-0 flex-1">
                <div className="font-mono text-xs text-white/40">
                  ${r.token.symbol} · {when(r.createdAt)}
                </div>
                <div className={`font-mono text-sm ${r.move.pct >= 0 ? "up" : "down"}`}>
                  {pctf(r.move.pct, 0)} in {r.move.hours}h
                </div>
              </div>
              {r.proof && <span className="chip border-up/40 text-up">◆ anchored</span>}
            </div>
            <h3 className="mt-3 line-clamp-2 font-medium text-white">{r.narrative.headline}</h3>
            <p className="mt-1 line-clamp-3 text-sm text-white/50">{r.narrative.summary}</p>
            <div className="mt-auto flex gap-2 pt-4">
              <a href={shareUrl(r)} className="btn-ghost flex-1 py-1.5 text-xs">
                Open
              </a>
              <button
                className="btn-ghost py-1.5 text-xs text-white/40"
                onClick={() => {
                  deleteReport(r.id);
                  setList(loadReports());
                }}
              >
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
