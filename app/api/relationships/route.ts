import { NextResponse } from "next/server";
import { relationshipGraph } from "@/lib/radar";
export const maxDuration = 60;
export const dynamic = "force-dynamic";
export async function GET() {
  try { return NextResponse.json(await relationshipGraph(10)); }
  catch (e: any) { return NextResponse.json({ error: e?.message }, { status: 500 }); }
}
