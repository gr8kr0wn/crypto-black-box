"use client";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";
import { Buffer } from "buffer";
import { useEffect, useState } from "react";
import { MEMO_PREFIX, Proof, SavedReport, sealHash, sealHashV1 } from "@/lib/seal";
import { short, when } from "@/lib/format";

const MEMO = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");

export const explorer = (sig: string) => `https://explorer.solana.com/tx/${sig}?cluster=devnet`;

export function ProveButton({ report, onProof }: { report: SavedReport; onProof: (p: Proof) => void }) {
  const { publicKey, sendTransaction } = useWallet();
  const { connection } = useConnection();
  const { setVisible } = useWalletModal();
  const [state, setState] = useState<"idle" | "busy" | "error">("idle");
  const [err, setErr] = useState("");

  if (report.proof) return null;

  async function prove() {
    if (!publicKey) return setVisible(true);
    setState("busy");
    setErr("");
    try {
      const hash = await sealHash(report);
      const memo = `${MEMO_PREFIX[2]}${hash}:${report.token.symbol}`;
      const ix = new TransactionInstruction({ programId: MEMO, keys: [{ pubkey: publicKey, isSigner: true, isWritable: false }], data: Buffer.from(memo, "utf8") });
      const tx = new Transaction().add(ix);
      const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash();
      tx.recentBlockhash = blockhash;
      tx.feePayer = publicKey;
      const sig = await sendTransaction(tx, connection);
      await connection.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, "confirmed");
      onProof({ v: 2, sig, hash, cluster: "devnet", signer: publicKey.toBase58(), at: Date.now() });
      setState("idle");
    } catch (e: any) {
      const msg = String(e?.message || e);
      setErr(/insufficient|0x1|debit an account/i.test(msg) ? "Your wallet needs devnet SOL. Get some free at faucet.solana.com, then try again." : msg.slice(0, 160));
      setState("error");
    }
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <button className="btn-ghost" onClick={prove} disabled={state === "busy"}>
        <span className="text-signal">◆</span>
        {state === "busy" ? "Anchoring on Solana…" : publicKey ? "Anchor proof on Solana" : "Connect wallet to anchor"}
      </button>
      {err && <span className="max-w-xs text-[11px] text-down">{err}</span>}
    </div>
  );
}

type Seal = { status: "checking" | "changed" | "missing" | "offline" } | { status: "ok"; by: string; at: number | null };

/** Recomputes the fingerprint, finds it in the Solana transaction, and reads who signed and when from there. */
export function ProofBadge({ report }: { report: SavedReport }) {
  const { connection } = useConnection();
  const [seal, setSeal] = useState<Seal>({ status: "checking" });
  const p = report.proof;

  useEffect(() => {
    if (!p) return;
    let alive = true;
    const done = (s: Seal) => alive && setSeal(s);
    (async () => {
      const hash = p.v === 2 ? await sealHash(report) : await sealHashV1(report);
      if (hash !== p.hash) return done({ status: "changed" });
      try {
        const tx = await connection.getTransaction(p.sig, { maxSupportedTransactionVersion: 0, commitment: "confirmed" });
        if (!tx) return done({ status: "missing" });
        const memo = MEMO_PREFIX[p.v === 2 ? 2 : 1] + hash;
        if (!tx.meta?.logMessages?.some((l) => l.includes(memo))) return done({ status: "changed" });
        done({ status: "ok", by: tx.transaction.message.staticAccountKeys[0].toBase58(), at: tx.blockTime ? tx.blockTime * 1000 : null });
      } catch {
        done({ status: "offline" });
      }
    })();
    return () => {
      alive = false;
    };
  }, [p, report, connection]);

  if (!p) return null;
  const tone = seal.status === "ok" ? "border-up/40 text-up" : seal.status === "changed" ? "border-down/40 text-down" : "border-white/15 text-white/50";
  const text =
    seal.status === "ok"
      ? `${p.v === 2 ? "Unchanged" : "Headline unchanged"} since ${seal.at ? when(seal.at) : "it was anchored"} · anchored by ${short(seal.by)}`
      : { checking: "Checking the proof…", changed: "Edited after it was anchored", missing: "Proof not found on Solana", offline: "Couldn't reach Solana to check the proof" }[seal.status];
  return (
    <a href={explorer(p.sig)} target="_blank" rel="noreferrer" className={`chip ${tone} max-w-full shrink whitespace-normal py-1`}>
      ◆ {text}
    </a>
  );
}
