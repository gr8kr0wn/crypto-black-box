"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import ReportView from "@/components/ReportView";
import { SavedReport, decodeShared, loadReports } from "@/lib/client-store";

export default function SharedReport() {
  const [r, setR] = useState<SavedReport | null | undefined>(undefined);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    const read = () => {
      const rep = decodeShared(location.hash);
      setR(rep);
      setSaved(!!rep && loadReports().some((x) => x.id === rep.id));
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  if (r === undefined) return <div className="panel scan h-64" />;
  if (r === null)
    return (
      <div className="panel mx-auto max-w-lg p-6 text-center">
        <p className="text-white/70">This report link is empty or damaged.</p>
        <Link href="/investigate" className="btn-primary mt-4">
          Start an investigation
        </Link>
      </div>
    );
  return <ReportView initial={r} saved={saved} />;
}
