import { NextResponse } from "next/server";
import { narrativeRadar } from "@/lib/radar";
export const dynamic = "force-dynamic";
export async function GET() {
  try { return NextResponse.json(await narrativeRadar()); }
  catch (e: any) { return NextResponse.json({ error: e?.message }, { status: 500 }); }
}
