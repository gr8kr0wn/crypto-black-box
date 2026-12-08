"use client";
import LZString from "lz-string";
import type { Report } from "./types";

export type Proof = { sig: string; hash: string; cluster: "devnet"; signer: string; at: number };
export type SavedReport = Report & { proof?: Proof };

const KEY = "cbb.reports.v1";

export function loadReports(): SavedReport[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]");
  } catch {
    return [];
  }
}

export function saveReport(r: SavedReport) {
  try {
    const all = loadReports().filter((x) => x.id !== r.id);
    all.unshift(r);
    localStorage.setItem(KEY, JSON.stringify(all.slice(0, 30)));
  } catch {}
}

export function deleteReport(id: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify(loadReports().filter((x) => x.id !== id)));
  } catch {}
}

/** Share links carry the whole report in the URL fragment, so no server-side storage is needed. */
export function shareUrl(r: SavedReport): string {
  // Thin out the chart series for shorter links (every 2nd hourly point).
  const slim = { ...r, series: r.series.filter((_, i) => i % 2 === 0 || i === r.series.length - 1), sol: r.sol.filter((_, i) => i % 4 === 0) };
  const enc = LZString.compressToEncodedURIComponent(JSON.stringify(slim));
  return `${location.origin}/report#${enc}`;
}

export function decodeShared(hash: string): SavedReport | null {
  try {
    const s = LZString.decompressFromEncodedURIComponent(hash.replace(/^#/, ""));
    return s ? JSON.parse(s) : null;
  } catch {
    return null;
  }
}

/** Canonical fingerprint of the report's findings (stable across chart thinning). */
export async function reportHash(r: Report): Promise<string> {
  const core = {
    id: r.id,
    createdAt: r.createdAt,
    mint: r.token.mint,
    pool: r.pool.address,
    move: r.move,
    timeline: r.timeline.map((e) => [e.t, e.kind, e.title]),
    hypotheses: r.hypotheses.map((h) => [h.id, h.confidence]),
    headline: r.narrative.headline,
  };
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(core)));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
