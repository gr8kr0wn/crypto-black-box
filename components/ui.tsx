import Link from "next/link";
import { ReactNode } from "react";

export function PageHead({ kicker, title, sub, children }: { kicker: string; title: string; sub?: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <div className="label text-signal/80">{kicker}</div>
        <h1 className="mt-1 text-2xl font-semibold text-white sm:text-3xl">{title}</h1>
        {sub && <p className="mt-1 max-w-2xl text-sm text-white/50">{sub}</p>}
      </div>
      {children}
    </div>
  );
}

export function TokenIcon({ src, sym, size = 28 }: { src?: string | null; sym: string; size?: number }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" width={size} height={size} className="shrink-0 rounded-full border border-white/10 bg-ink-800" style={{ width: size, height: size }} />
  ) : (
    <span className="grid shrink-0 place-items-center rounded-full border border-white/10 bg-ink-800 font-mono text-[9px] text-white/60" style={{ width: size, height: size }}>
      {sym.slice(0, 3)}
    </span>
  );
}

export function ErrorBox({ msg }: { msg: string }) {
  return (
    <div className="panel p-5 text-sm text-white/60">
      <div className="label mb-1 text-down">Signal lost</div>
      {msg}
      <div className="mt-2 text-xs text-white/35">CoinGecko&apos;s free tier is rate-limited, so try again in a minute.</div>
    </div>
  );
}

export function InvestigateLink({ q, children, className = "" }: { q: string; children?: ReactNode; className?: string }) {
  return (
    <Link href={`/investigate/${encodeURIComponent(q)}`} className={`rounded-lg border border-signal/30 px-2.5 py-1 font-mono text-[11px] text-signal hover:bg-signal/10 ${className}`}>
      {children ?? "Investigate →"}
    </Link>
  );
}
