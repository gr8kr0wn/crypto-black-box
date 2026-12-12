import type { Narrative, Report } from "./types";
import { pctf, usd, when } from "./format";

const BASE = (process.env.AI_BASE_URL || "https://api.groq.com/openai/v1").replace(/\/$/, "");
const KEY = process.env.AI_API_KEY || "";
const MODEL = process.env.AI_MODEL || "openai/gpt-oss-120b";

export const aiEnabled = () => !!KEY;
export const aiModel = () => MODEL;

type Msg = { role: "system" | "user" | "assistant"; content: string };

export async function chat(messages: Msg[], opts: { json?: boolean; maxTokens?: number } = {}): Promise<string | null> {
  if (!KEY) return null;
  try {
    const res = await fetch(`${BASE}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${KEY}` },
      body: JSON.stringify({
        model: MODEL,
        messages,
        temperature: 0.3,
        max_tokens: opts.maxTokens ?? 900,
        // Reasoning models (gpt-oss) would otherwise spend the token budget thinking.
        ...(/gpt-oss/i.test(MODEL) ? { reasoning_effort: "low" } : {}),
        ...(opts.json ? { response_format: { type: "json_object" } } : {}),
      }),
      cache: "no-store",
    });
    if (!res.ok) {
      console.error("AI error", res.status, await res.text().catch(() => ""));
      return null;
    }
    const j = await res.json();
    return j?.choices?.[0]?.message?.content ?? null;
  } catch (e) {
    console.error("AI fetch failed", e);
    return null;
  }
}

export const ANALYST_RULES = `You are "The Black Box", a crypto market forensics analyst.
Rules:
- Explain what happened using ONLY the evidence provided. Never invent news, tweets, partnerships, listings or people.
- You do not have news or social data. If the cause is probably off-chain (news, influencer, listing), say that the data shows the footprint but not the trigger.
- Never predict prices or give buy/sell advice. Focus on the present and the past.
- Use "possible", "consistent with", "the data suggests". Cite concrete numbers.
- Plain English, short sentences, no hype, no emojis.`;

function evidencePack(r: Omit<Report, "narrative">) {
  return {
    token: `${r.token.name} ($${r.token.symbol})`,
    categories: r.token.categories,
    pool: { dex: r.pool.dex, created: r.pool.createdAt, liquidityUsd: Math.round(r.pool.liquidity), fdvUsd: Math.round(r.pool.fdv) },
    move: {
      direction: r.move.direction,
      percent: +r.move.pct.toFixed(1),
      hours: r.move.hours,
      from: when(r.move.startT),
      to: when(r.move.endT),
      sinceExtremePercent: +r.move.retraceFromExtremePct.toFixed(1),
    },
    metrics: Object.fromEntries(
      Object.entries(r.metrics).map(([k, v]) => [k, typeof v === "number" ? +v.toFixed(2) : v])
    ),
    timeline: r.timeline.map((e) => `${when(e.t)} — ${e.title}: ${e.detail}`),
    hypotheses: r.hypotheses.map((h) => ({ title: h.title, confidence: h.confidence, evidence: h.evidence })),
    riskFlags: r.flags.map((f) => `${f.title}: ${f.detail}`),
    coMovers: r.coMovers.map((c) => `$${c.symbol} ${pctf(c.change, 0)}`),
  };
}

export async function narrate(r: Omit<Report, "narrative">): Promise<Narrative> {
  const out = await chat(
    [
      { role: "system", content: ANALYST_RULES },
      {
        role: "user",
        content: `Reconstruct this market event as an investigation report. Return JSON with keys:
"headline" (max 12 words, punchy but factual),
"summary" (2 sentences),
"story" (array of 3-5 short paragraphs that walk through the timeline in order and weigh the possible explanations),
"openQuestions" (array of 2-3 things the data cannot answer, e.g. what off-chain trigger to check).

EVIDENCE:
${JSON.stringify(evidencePack(r), null, 1)}`,
      },
    ],
    { json: true, maxTokens: 1100 }
  );
  if (out) {
    try {
      const j = JSON.parse(out.replace(/^```json|```$/g, "").trim());
      if (j.headline && j.summary) {
        return {
          headline: String(j.headline),
          summary: String(j.summary),
          story: Array.isArray(j.story) ? j.story.map(String).slice(0, 6) : [],
          openQuestions: Array.isArray(j.openQuestions) ? j.openQuestions.map(String).slice(0, 4) : [],
          engine: "ai",
          model: MODEL,
        };
      }
    } catch {}
  }
  return rulesNarrative(r);
}

// Lowercase the first letter only, so names like "Solana" and "SOL" keep their capitals.
const lc = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export function rulesNarrative(r: Omit<Report, "narrative">): Narrative {
  const m = r.metrics;
  const sym = `$${r.token.symbol}`;
  const dirWord = r.move.direction === "up" ? "rallied" : "dropped";
  const top = r.hypotheses[0];
  const second = r.hypotheses[1];

  const headline =
    r.move.direction === "up"
      ? `${sym} ${pctf(r.move.pct, 0)} in ${r.move.hours}h${top ? `: ${lc(top.title)}` : ""}`
      : `${sym} ${pctf(r.move.pct, 0)} in ${r.move.hours}h${top ? `: ${lc(top.title)}` : ""}`;

  const summary = `${sym} ${dirWord} ${Math.abs(r.move.pct).toFixed(0)}% over ${r.move.hours} hours while SOL moved ${pctf(m.solChangeDuringMove)}. ${
    top ? `The strongest explanation in the data is "${lc(top.title)}" (${top.confidence} confidence).` : "No single explanation stands out in the data."
  }`;

  const story: string[] = [];
  story.push(
    `Before the move, ${sym} traded quietly at about ${usd(m.baselineHourlyVol)} per hour${
      m.leadHours ? `. Volume started climbing ${m.leadHours}h before the price did, an early footprint of whatever was coming` : ""
    }.`
  );
  story.push(
    `Then the price ${dirWord} from ${usd(r.move.fromPrice)} to ${usd(r.move.toPrice)}. At the busiest hour, volume reached ${usd(m.peakHourlyVol)}, ${m.volMultiple.toFixed(1)}× the baseline.`
  );
  if (top) story.push(`${top.title}: ${top.evidence.join(" ")}`);
  if (second) story.push(`Also consistent with the data: ${lc(second.title)}. ${second.evidence[0]}`);
  if (Math.abs(r.move.retraceFromExtremePct) > 5)
    story.push(`Since the ${r.move.direction === "up" ? "peak" : "low"}, price has moved ${pctf(r.move.retraceFromExtremePct, 0)}.`);

  return {
    headline,
    summary,
    story,
    openQuestions: [
      "Was there an off-chain trigger (an announcement, a listing, an influencer post) around the ignition hour?",
      m.topWalletShare != null && m.topWalletShare > 30 ? "Who are the top wallets, and are they linked to the deployer?" : "Will participation hold up now that the move has cooled?",
    ],
    engine: "rules",
  };
}
