"use client";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";
import { Buffer } from "buffer";
import { useEffect, useState } from "react";
import { Proof, SavedReport, reportHash } from "@/lib/client-store";
import { short } from "@/lib/format";

const MEMO = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");
const PREFIX = "blackbox:v1:";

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
      const hash = await reportHash(report);
      const memo = `${PREFIX}${hash}:${report.token.symbol}`;
      const ix = new TransactionInstruction({ programId: MEMO, keys: [{ pubkey: publicKey, isSigner: true, isWritable: false }], data: Buffer.from(memo, "utf8") });
      const tx = new Transaction().add(ix);
      const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash();
      tx.recentBlockhash = blockhash;
      tx.feePayer = publicKey;
      const sig = await sendTransaction(tx, connection);
      await connection.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, "confirmed");
      onProof({ sig, hash, cluster: "devnet", signer: publicKey.toBase58(), at: Date.now() });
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

export function ProofBadge({ report }: { report: SavedReport }) {
  const { connection } = useConnection();
  const [status, setStatus] = useState<"checking" | "valid" | "mismatch" | "missing">("checking");
  const p = report.proof;

  useEffect(() => {
    if (!p) return;
    let alive = true;
    (async () => {
      try {
        const hash = await reportHash(report);
        if (hash !== p.hash) return alive && setStatus("mismatch");
        const tx = await connection.getTransaction(p.sig, { maxSupportedTransactionVersion: 0, commitment: "confirmed" });
        const logs = tx?.meta?.logMessages?.join("\n") || "";
        alive && setStatus(logs.includes(PREFIX + hash) ? "valid" : tx ? "mismatch" : "missing");
      } catch {
        alive && setStatus("missing");
      }
    })();
    return () => {
      alive = false;
    };
  }, [p, report, connection]);

  if (!p) return null;
  const tone = status === "valid" ? "border-up/40 text-up" : status === "checking" ? "border-white/15 text-white/50" : "border-down/40 text-down";
  const text = status === "valid" ? "Verified on Solana" : status === "checking" ? "Verifying proof…" : status === "mismatch" ? "Proof mismatch: report was altered" : "Proof not found";
  return (
    <a href={explorer(p.sig)} target="_blank" rel="noreferrer" className={`chip ${tone} py-1`}>
      ◆ {text} · {short(p.sig, 5)}
    </a>
  );
}
