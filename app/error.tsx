"use client";
import { useEffect } from "react";
import { isStaleBuild, reloadOnce } from "@/lib/recover";

export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
    if (isStaleBuild(error)) reloadOnce();
  }, [error]);
  return (
    <div className="panel mx-auto mt-10 max-w-md p-6 text-center">
      <div className="label text-signal">Something glitched</div>
      <p className="mt-2 text-white/70">This screen hit an error. Your saved reports are safe.</p>
      <div className="mt-5 flex justify-center gap-2">
        <button className="btn-primary" onClick={() => reset()}>Try again</button>
        <button className="btn-ghost" onClick={() => location.reload()}>Reload</button>
      </div>
      <p className="mt-4 break-words font-mono text-[10px] text-white/25">{error?.message?.slice(0, 140)}</p>
    </div>
  );
}
