"use client";
import { useEffect } from "react";
import { isStaleBuild, reloadOnce } from "@/lib/recover";

export default function GlobalError({ error }: { error: Error }) {
  useEffect(() => {
    if (isStaleBuild(error)) reloadOnce();
  }, [error]);
  return (
    <html lang="en">
      <body style={{ background: "#05070a", color: "#d9e1ec", fontFamily: "system-ui, sans-serif", display: "grid", placeItems: "center", minHeight: "100vh", margin: 0, padding: 24, textAlign: "center" }}>
        <div>
          <div style={{ color: "#f5b83d", fontSize: 11, letterSpacing: "0.2em" }}>CRYPTO BLACK BOX</div>
          <p style={{ marginTop: 12 }}>The app needs a quick reload.</p>
          <button onClick={() => location.reload()} style={{ marginTop: 16, background: "#f5b83d", color: "#05070a", border: 0, borderRadius: 12, padding: "10px 18px", fontWeight: 600 }}>
            Reload
          </button>
          <p style={{ marginTop: 16, fontSize: 10, opacity: 0.3, wordBreak: "break-word" }}>{error?.message?.slice(0, 140)}</p>
        </div>
      </body>
    </html>
  );
}
