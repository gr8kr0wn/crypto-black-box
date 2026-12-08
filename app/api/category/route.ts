import { NextRequest, NextResponse } from "next/server";
import { marketsByCategory } from "@/lib/cg";

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
  try {
    return NextResponse.json(await marketsByCategory(id, 8), { headers: { "cache-control": "s-maxage=600" } });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message }, { status: 500 });
  }
}
