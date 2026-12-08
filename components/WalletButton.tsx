"use client";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { useEffect, useRef, useState } from "react";
import { IconWallet } from "./Icons";

/** Compact wallet pill: "Connect" when idle, short address when connected, menu to disconnect. */
export default function WalletButton() {
  const { publicKey, wallet, connecting, disconnect } = useWallet();
  const { setVisible } = useWalletModal();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);

  const addr = publicKey?.toBase58();
  const label = connecting ? "Connecting…" : addr ? `${addr.slice(0, 4)}…${addr.slice(-4)}` : "Connect";

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => (addr ? setOpen((o) => !o) : setVisible(true))}
        className={`flex h-9 items-center gap-2 rounded-full border px-3.5 text-[13px] font-medium transition ${
          addr ? "border-up/30 bg-up/10 text-up" : "border-white/10 bg-white/[0.04] text-white/85 hover:bg-white/[0.08]"
        }`}
      >
        {wallet?.adapter.icon && addr ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={wallet.adapter.icon} alt="" className="h-4 w-4 rounded" />
        ) : (
          <IconWallet className="h-4 w-4" />
        )}
        <span className="font-mono">{label}</span>
      </button>
      {open && addr && (
        <div className="absolute right-0 top-11 z-50 w-44 overflow-hidden rounded-xl border border-white/10 bg-ink-900 p-1 text-sm shadow-2xl">
          <button className="w-full rounded-lg px-3 py-2 text-left text-white/70 hover:bg-white/5" onClick={() => { navigator.clipboard?.writeText(addr); setOpen(false); }}>
            Copy address
          </button>
          <button className="w-full rounded-lg px-3 py-2 text-left text-white/70 hover:bg-white/5" onClick={() => { setVisible(true); setOpen(false); }}>
            Change wallet
          </button>
          <button className="w-full rounded-lg px-3 py-2 text-left text-down hover:bg-down/10" onClick={() => { disconnect().catch(() => {}); setOpen(false); }}>
            Disconnect
          </button>
        </div>
      )}
    </div>
  );
}
