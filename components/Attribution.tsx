// CoinGecko attribution, required wherever CoinGecko API data is displayed.
export const CG_URL = "https://www.coingecko.com/en/api";

export function CgBadge({ className = "" }: { className?: string }) {
  return (
    <a
      href={CG_URL}
      target="_blank"
      rel="noreferrer"
      className={`inline-flex items-center gap-1 whitespace-nowrap font-mono text-[10px] normal-case tracking-normal text-white/40 hover:text-white/70 ${className}`}
    >
      <span className="inline-block h-2 w-2 rounded-full bg-[#8DC63F]" />
      Data: CoinGecko
    </a>
  );
}

export function DataFooter() {
  return (
    <footer className="mt-10 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-4 text-[11px] text-white/35">
      <span className="flex items-center gap-1.5">
        <span className="inline-block h-2 w-2 rounded-full bg-[#8DC63F]" />
        Market and onchain data by{" "}
        <a href={CG_URL} target="_blank" rel="noreferrer" className="text-white/60 underline-offset-2 hover:underline">
          CoinGecko API
        </a>
        . Proofs on Solana.
      </span>
      <span>Not financial advice. No predictions.</span>
    </footer>
  );
}
