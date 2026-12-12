"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ReactNode } from "react";
import { IconHome, IconLinks, IconRadar, IconReports, IconSearch, IconSpark } from "./Icons";
import WalletButton from "./WalletButton";
import SafeBoundary from "./SafeBoundary";
import { DataFooter } from "./Attribution";

const NAV = [
  { href: "/", label: "Overview", short: "Home", Icon: IconHome },
  { href: "/radar", label: "Narrative Radar", short: "Radar", Icon: IconRadar },
  { href: "/investigate", label: "Investigations", short: "Investigate", Icon: IconSearch },
  { href: "/relationships", label: "Relationships", short: "Links", Icon: IconLinks },
  { href: "/reports", label: "Reports", short: "Reports", Icon: IconReports },
  { href: "/ask", label: "Ask Intelligence", short: "Ask", Icon: IconSpark },
];
// Phone bar: four destinations around a raised primary action. Reports lives in the top bar.
const MOBILE = [NAV[0], NAV[1], NAV[2], NAV[3], NAV[5]];

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className="flex items-center gap-2.5" aria-label="Crypto Black Box home">
      <span className="relative grid h-8 w-8 place-items-center rounded-[10px] border border-signal/30 bg-gradient-to-b from-ink-800 to-ink-950">
        <span className="h-2.5 w-2.5 rounded-[3px] bg-signal shadow-[0_0_14px_rgba(245,184,61,0.9)]" />
      </span>
      <span className="leading-none">
        <span className="block text-[13px] font-semibold tracking-[0.04em] text-white">BLACK BOX</span>
        {!compact && <span className="mt-0.5 block font-mono text-[9px] uppercase tracking-[0.24em] text-white/35">market forensics</span>}
      </span>
    </Link>
  );
}

export default function Shell({ children }: { children: ReactNode }) {
  const path = usePathname() || "/";
  const active = (h: string) => (h === "/" ? path === "/" : path.startsWith(h) || (h === "/reports" && path.startsWith("/report")));
  const current = NAV.find((n) => active(n.href));

  return (
    <div className="min-h-screen">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-white/[0.06] bg-ink-950/85 px-4 py-5 backdrop-blur-xl lg:flex">
        <Logo />
        <div className="label mb-2 mt-9 px-3">Workspace</div>
        <nav className="space-y-0.5">
          {NAV.map(({ href, label, Icon }) => {
            const on = active(href);
            return (
              <Link
                key={href}
                href={href}
                className={`group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] transition ${
                  on ? "bg-white/[0.06] text-white" : "text-white/55 hover:bg-white/[0.03] hover:text-white"
                }`}
              >
                {on && <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r bg-signal" />}
                <Icon className={`h-[18px] w-[18px] ${on ? "text-signal" : "text-white/40 group-hover:text-white/70"}`} />
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto rounded-2xl border border-white/[0.06] bg-gradient-to-b from-ink-850 to-ink-900 p-4 text-[12px] leading-relaxed text-white/45">
          <div className="label mb-1.5 text-signal/80">Principle</div>
          No predictions. We read the present by investigating the past.
          <div className="mt-3 flex items-center gap-1.5 font-mono text-[10px] text-white/30">
            <span className="h-1.5 w-1.5 rounded-full bg-up" /> CoinGecko data · Solana
          </div>
        </div>
      </aside>

      <div className="lg:pl-64">
        {/* Top bar */}
        <header className="sticky top-0 z-20 border-b border-white/[0.06] bg-ink-950/75 backdrop-blur-xl">
          <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 lg:h-16 lg:px-8">
            <div className="flex min-w-0 items-center gap-3 lg:hidden">
              <Logo compact />
            </div>
            <div className="hidden min-w-0 items-center gap-3 lg:flex">
              <span className="text-[15px] font-medium text-white">{current?.label ?? "Case file"}</span>
              <span className="chip border-up/25 py-0.5 text-up">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-up" /> LIVE
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href="/reports"
                aria-label="Reports"
                className={`grid h-9 w-9 place-items-center rounded-full border transition lg:hidden ${
                  active("/reports") ? "border-signal/40 bg-signal/10 text-signal" : "border-white/10 bg-white/[0.04] text-white/70"
                }`}
              >
                <IconReports className="h-[18px] w-[18px]" />
              </Link>
              <SafeBoundary fallback={null}>
                <WalletButton />
              </SafeBoundary>
            </div>
          </div>
        </header>

        <main className="mx-auto min-w-0 max-w-7xl px-4 pb-32 pt-6 lg:px-8 lg:pb-12">
          {children}
          <DataFooter />
        </main>
      </div>

      {/* Phone tab bar: floating glass bar with a raised primary action */}
      <nav aria-label="Primary" className="fixed inset-x-3 z-30 lg:hidden" style={{ bottom: "max(12px, env(safe-area-inset-bottom))" }}>
        <div className="relative grid grid-cols-5 items-end rounded-[22px] border border-white/[0.08] bg-ink-900/95 px-1.5 py-1.5 shadow-[0_12px_40px_rgba(0,0,0,0.55)] backdrop-blur-xl">
          {MOBILE.map(({ href, short, Icon }) => {
            const on = active(href);
            if (href === "/investigate")
              return (
                <Link key={href} href={href} aria-label="Investigate" className="flex flex-col items-center">
                  <span
                    className={`-mt-7 grid h-14 w-14 place-items-center rounded-2xl border-4 border-ink-950 bg-signal text-ink-950 transition ${
                      on ? "shadow-[0_6px_26px_rgba(245,184,61,0.6)]" : "shadow-[0_6px_20px_rgba(245,184,61,0.3)]"
                    }`}
                  >
                    <IconSearch className="h-6 w-6" />
                  </span>
                  <span className={`mt-1 text-[10px] font-medium ${on ? "text-signal" : "text-white/55"}`}>{short}</span>
                </Link>
              );
            return (
              <Link key={href} href={href} className="flex flex-col items-center gap-1 py-1">
                <span className={`grid h-8 w-12 place-items-center rounded-full transition ${on ? "bg-signal/15 text-signal" : "text-white/45"}`}>
                  <Icon className="h-5 w-5" />
                </span>
                <span className={`text-[10px] font-medium ${on ? "text-white" : "text-white/45"}`}>{short}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
