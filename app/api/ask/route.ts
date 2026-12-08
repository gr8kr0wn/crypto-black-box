import { NextRequest, NextResponse } from "next/server";
import { ask } from "@/lib/ask";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { question, history } = await req.json();
    if (!question || typeof question !== "string") return NextResponse.json({ error: "Missing question" }, { status: 400 });
    const out = await ask(question.slice(0, 500), Array.isArray(history) ? history.slice(-6) : []);
    return NextResponse.json(out);
  } catch (e: any) {
    console.error(e);
    return NextResponse.json({ error: e?.message || "Something went wrong" }, { status: e?.status === 429 ? 429 : 500 });
  }
}
