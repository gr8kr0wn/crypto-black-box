"use client";
import LZString from "lz-string";
import { SavedReport, slim } from "./seal";

export type { Proof, SavedReport } from "./seal";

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
  // Fewer chart points make shorter links. The seal is computed on this same thinned form.
  const small =
    r.v === 1 ? { ...r, series: r.series.filter((_, i) => i % 2 === 0 || i === r.series.length - 1), sol: (r.sol ?? []).filter((_, i) => i % 4 === 0) } : slim(r);
  const enc = LZString.compressToEncodedURIComponent(JSON.stringify(small));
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
