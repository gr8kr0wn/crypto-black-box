"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import dynamic from "next/dynamic";
import { ReactNode } from "react";

const WalletMultiButton = dynamic(() => import("@solana/wallet-adapter-react-ui").then((m) => m.WalletMultiButton), {
  ssr: false,
});

const NAV = [
  { href: "/", label: "Overview", short: "Home", icon: "◎" },
  { href: "/radar", label: "Radar", short: "Radar", icon: "◉" },
  { href: "/investigate", label: "Investigations", short: "Cases", icon: "⌖" },
  { href: "/relationships", label: "Relationships", short: "Links", icon: "⋈" },
  { href: "/reports", label: "Reports", short: "Reports", icon: "▤" },
  { href: "/ask", label: "Ask Intelligence", short: "Ask", icon: "✦" },
];

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5">
      <span className="relative grid h-8 w-8 place-items-center rounded-lg border border-signal/40 bg-ink-850">
        <span className="h-3 w-3 rounded-sm bg-signal shadow-[0_0_18px_rgba(245,184,61,0.8)]" />
      </span>
      <span className="leading-none">
        <span className="block text-[13px] font-semibold tracking-wide text-white">CRYPTO BLACK BOX</span>
        <span className="block font-mono text-[9px] uppercase tracking-[0.25em] text-white/35">market forensics</span>
      </span>
    </Link>
  );
}

export default function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const active = (h: string) => (h === "/" ? path === "/" : path.startsWith(h) || (h === "/reports" && path.startsWith("/report")));
  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-white/[0.06] bg-ink-950/80 px-4 py-5 backdrop-blur lg:flex">
        <Logo />
        <nav className="mt-8 space-y-1">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
                active(n.href) ? "bg-white/[0.06] text-white" : "text-white/50 hover:bg-white/[0.03] hover:text-white/80"
              }`}
            >
              <span className={`w-4 text-center ${active(n.href) ? "text-signal" : ""}`}>{n.icon}</span>
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto rounded-xl border border-white/[0.06] bg-ink-900 p-3 text-[11px] leading-relaxed text-white/40">
          <div className="label mb-1 text-signal/70">Principle</div>
          No predictions. We figure out the present by investigating the past.
          <div className="mt-2 font-mono text-[9px] text-white/25">Data · CoinGecko API · Solana</div>
        </div>
      </aside>

      <div className="lg:pl-60">
        <header className="sticky top-0 z-20 flex min-w-0 items-center justify-between gap-3 border-b border-white/[0.06] bg-ink-950/70 px-4 py-3 backdrop-blur lg:px-8">
          <div className="lg:hidden">
            <Logo />
          </div>
          <div className="hidden items-center gap-2 font-mono text-[11px] text-white/35 lg:flex">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-up" /> LIVE · Solana mainnet data · proofs on devnet
          </div>
          <WalletMultiButton />
        </header>
        <main className="mx-auto min-w-0 max-w-7xl px-4 pb-28 pt-6 lg:px-8 lg:pb-12">{children}</main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-white/[0.06] bg-ink-950/95 backdrop-blur lg:hidden">
        {NAV.map((n) => (
          <Link key={n.href} href={n.href} className={`flex min-w-0 flex-col items-center gap-1 pb-[max(10px,env(safe-area-inset-bottom))] pt-2.5 text-[10px] ${active(n.href) ? "text-signal" : "text-white/45"}`}>
            <span className="text-base leading-none">{n.icon}</span>
            {n.short}
          </Link>
        ))}
      </nav>
    </div>
  );
}
