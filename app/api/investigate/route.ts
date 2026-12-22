import { NextRequest, NextResponse } from "next/server";
import { investigate } from "@/lib/engine";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q")?.trim();
  if (!q) return NextResponse.json({ error: "Missing ?q= (ticker, token mint or pool address)" }, { status: 400 });
  try {
    const report = await investigate(q);
    return NextResponse.json(report, { headers: { "cache-control": "s-maxage=120, stale-while-revalidate=300" } });
  } catch (e: any) {
    console.error(e);
    const status = e?.status === 429 ? 429 : /couldn't find|enough history|barely (trades|moved)/i.test(e?.message) ? 404 : 500;
    return NextResponse.json({ error: e?.message || "Investigation failed" }, { status });
  }
}
