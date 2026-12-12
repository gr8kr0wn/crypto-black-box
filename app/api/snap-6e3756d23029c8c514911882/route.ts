// TEMPORARY: one-off data snapshot for README screenshots. Removed after use.
import { NextResponse } from "next/server";
import { global, trendingPools, trendingSearch } from "@/lib/cg";
import { narrativeRadar, relationshipGraph } from "@/lib/radar";
import { investigate } from "@/lib/engine";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  const [g, pools, trend, radar, rel, wif] = await Promise.all([
    global(), trendingPools("24h"), trendingSearch(), narrativeRadar(), relationshipGraph(10), investigate("WIF"),
  ]);
  const urls = new Set<string>();
  pools.forEach((p) => p.base?.image && urls.add(p.base.image));
  trend.coins.forEach((c) => c.thumb && urls.add(c.thumb));
  radar.slice(0, 40).forEach((n) => n.topImages.forEach((u) => urls.add(u)));
  rel.nodes.forEach((n) => n.image && urls.add(n.image));
  if (wif.token.image) urls.add(wif.token.image);
  const images: Record<string, string> = {};
  await Promise.all(
    [...urls].slice(0, 160).map(async (u) => {
      try {
        const r = await fetch(u.replace("/large/", "/small/"));
        if (!r.ok) return;
        const b = Buffer.from(await r.arrayBuffer());
        if (b.length > 60000) return;
        images[u] = `data:${r.headers.get("content-type") || "image/png"};base64,${b.toString("base64")}`;
      } catch {}
    })
  );
  return NextResponse.json({ g, pools, trend, radar, rel, wif, images });
}
