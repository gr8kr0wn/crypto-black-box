// What the Solana seal covers. Version 2 hashes the whole report: every number, line of evidence, flag and
// paragraph. Version 1 only hashed the headline, the size of the move and the timeline titles, so the rest
// could be edited without breaking it. Old seals are still checked, but labelled as partial.
import type { Report } from "./types";

export type Proof = { v?: 2; sig: string; hash: string; cluster: "devnet"; signer: string; at: number };
export type SavedReport = Report & { proof?: Proof };

export const MEMO_PREFIX = { 1: "blackbox:v1:", 2: "blackbox:v2:" } as const;

/** The same content always gives the same text: keys sorted, missing values dropped. */
export function canonical(v: unknown): string {
  if (v === undefined || v === null) return "null";
  if (typeof v !== "object") return JSON.stringify(v) ?? "null";
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o)
    .filter((k) => o[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`)
    .join(",")}}`;
}

/** The form a report is sealed and shared in: half the chart points, prices to six figures. Running it twice changes nothing. */
export function slim(r: SavedReport): SavedReport {
  if (r.slim || r.v === 1) return r;
  const six = (x: number) => +x.toPrecision(6);
  return { ...r, slim: true, series: r.series.filter((_, i) => i % 2 === 0 || i === r.series.length - 1).map((s) => ({ t: s.t, c: six(s.c), v: six(s.v) })) };
}

async function sha256(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function sealHash(r: SavedReport): Promise<string> {
  const { proof: _, ...rest } = slim(r);
  return sha256(canonical(rest));
}

/** The old, partial fingerprint. Only used to check seals made before version 2. */
export async function sealHashV1(r: Report): Promise<string> {
  return sha256(
    JSON.stringify({
      id: r.id,
      createdAt: r.createdAt,
      mint: r.token.mint,
      pool: r.pool.address,
      move: r.move,
      timeline: r.timeline.map((e) => [e.t, e.kind, e.title]),
      hypotheses: r.hypotheses.map((h) => [h.id, h.confidence]),
      headline: r.narrative.headline,
    })
  );
}

/** The parts of a Solana transaction the check needs. */
export type SealTx = { logs: string[]; signer: string; at: number | null };
export type Seal =
  | { status: "changed" | "missing" | "offline" }
  /** `partial` is an old seal, which only covers the headline, the move and the timeline titles. */
  | { status: "ok"; partial: boolean; by: string; at: number | null };

/**
 * Recomputes the fingerprint and looks for it in the transaction. Who signed and when come from Solana,
 * not from the report, because a report can claim anything.
 */
export async function readSeal(r: SavedReport, getTx: (sig: string) => Promise<SealTx | null>): Promise<Seal> {
  const p = r.proof!;
  const full = p.v === 2;
  const hash = full ? await sealHash(r) : await sealHashV1(r);
  if (hash !== p.hash) return { status: "changed" };
  let tx: SealTx | null;
  try {
    tx = await getTx(p.sig);
  } catch {
    return { status: "offline" };
  }
  if (!tx) return { status: "missing" };
  if (!tx.logs.some((l) => l.includes(MEMO_PREFIX[full ? 2 : 1] + hash))) return { status: "changed" };
  return { status: "ok", partial: !full, by: tx.signer, at: tx.at };
}
