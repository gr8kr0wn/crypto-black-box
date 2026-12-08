"use client";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import "@solana/wallet-adapter-react-ui/styles.css";
import { ReactNode, useCallback, useEffect, useMemo } from "react";
import { isStaleBuild, reloadOnce } from "@/lib/recover";

export const RPC = process.env.NEXT_PUBLIC_SOLANA_RPC || "https://api.devnet.solana.com";

export default function Providers({ children }: { children: ReactNode }) {
  // Wallet Standard auto-detects Phantom, Solflare, Backpack etc. — no adapters needed.
  const wallets = useMemo(() => [], []);
  // Wallet errors (rejected, missing extension, in-app browser quirks) are logged, never thrown at the page.
  const onError = useCallback((e: unknown) => console.warn("wallet:", e), []);
  useEffect(() => {
    const h = (ev: PromiseRejectionEvent | ErrorEvent) => {
      const err = "reason" in ev ? ev.reason : ev.error;
      if (isStaleBuild(err)) reloadOnce();
    };
    window.addEventListener("unhandledrejection", h);
    window.addEventListener("error", h);
    return () => {
      window.removeEventListener("unhandledrejection", h);
      window.removeEventListener("error", h);
    };
  }, []);
  return (
    <ConnectionProvider endpoint={RPC}>
      <WalletProvider wallets={wallets} onError={onError}>
        <WalletModalProvider>{children}</WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
