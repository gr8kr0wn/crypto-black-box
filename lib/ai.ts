import type { Narrative, Report } from "./types";
import { pctf, times, typicalUsd, usd, when } from "./format";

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
- Only offer explanations listed under "explanations". Treat everything under "ruledOut" as ruled out, and say when something under "couldNotCheck" matters.
- If "explanations" is empty, say plainly that the market data doesn't explain the move.
- Don't suggest insiders, coordination or manipulation. Where a caveat is given, include it.
- Never predict prices or give buy/sell advice. Focus on the present and the past.
- Use "possible", "consistent with", "the data suggests". Cite concrete numbers, exactly as given.
- Plain English, short sentences, no hype, no emojis.`;

type Evidence = Omit<Report, "narrative">;

function evidencePack(r: Evidence) {
  const m = r.metrics;
  const two = (x: number | null | undefined) => (x == null ? null : +x.toFixed(2));
  return {
    token: `${r.token.name} ($${r.token.symbol})`,
    categories: r.token.categories,
    pool: { dex: r.pool.dex, opened: r.pool.createdAt, liquidityUsd: Math.round(r.pool.liquidity), fdvUsd: r.pool.fdv == null ? null : Math.round(r.pool.fdv) },
    move: {
      direction: r.move.direction,
      percent: +r.move.pct.toFixed(1),
      hours: r.move.hours,
      from: when(r.move.startT),
      to: when(r.move.endT),
      percentSinceThen: +r.move.retraceFromExtremePct.toFixed(1),
    },
    howUnusual: r.unusual ? `Bigger than the largest swing of ${r.unusual.bigger} of ${r.unusual.of} established Solana tokens this week` : null,
    sameHours: { solPercent: two(m.solChangeDuringMove), middleEstablishedTokenPercent: two(m.peerChangeDuringMove) },
    volume: {
      typicalHourBeforeTheMove: m.hasBefore === false ? "unknown, there was hardly any trading before it" : typicalUsd(m.baselineHourlyVol),
      busiestHour: usd(m.peakHourlyVol),
      busiestHourAgainstTypical: m.hasBefore === false ? null : times(m.volMultiple),
    },
    timeline: r.timeline.map((e) => `${when(e.t)}: ${e.title}. ${e.detail}`),
    explanations: r.hypotheses.map((h) => ({ title: h.title, strength: h.confidence, evidence: h.evidence, caveat: h.caveat })),
    ruledOut: (r.ruledOut ?? []).map((c) => `${c.title}: ${c.reason}`),
    couldNotCheck: (r.unchecked ?? []).map((c) => `${c.title}: ${c.reason}`),
    riskFlags: r.flags.map((f) => `${f.title}: ${f.detail}`),
  };
}

export async function narrate(r: Evidence): Promise<Narrative> {
  const out = await chat(
    [
      { role: "system", content: ANALYST_RULES },
      {
        role: "user",
        content: `Reconstruct this market event as an investigation report. Return JSON with keys:
"headline" (max 12 words, punchy but factual),
"summary" (2 sentences),
"story" (array of 3-5 short paragraphs that walk through the timeline in order and weigh the explanations),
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

export function rulesNarrative(r: Evidence): Narrative {
  const m = r.metrics;
  const sym = `$${r.token.symbol}`;
  const up = r.move.direction === "up";
  const did = `${up ? "rose" : "fell"} ${Math.abs(r.move.pct).toFixed(0)}%`;
  const top = r.hypotheses[0];
  const u = r.unusual;
  const ordinary = !!u && u.bigger <= u.of / 2;
  const ten = u ? `the ${u.of} established Solana tokens we compare with` : "";

  const why = top?.confidence === "strong" ? top.short : ordinary ? "a normal week for a Solana token" : top?.short ?? "no clear cause in the market data";
  const headline = `${sym} ${pctf(r.move.pct, 0)} in ${r.move.hours}h: ${why}`;

  const scale = !u
    ? "."
    : ordinary
      ? `. That's an ordinary swing: ${u.of - u.bigger} of ${ten} moved more this week.`
      : u.bigger === u.of
        ? `, a bigger swing than any of ${ten} made this week.`
        : `, a bigger swing than ${u.bigger} of ${ten} made this week.`;
  const summary = `${sym} ${did} over ${r.move.hours} hours${scale} ${top ? top.evidence[0] : "None of the checks explains it, so the trigger was probably outside the market data."}`;

  const story: string[] = [
    m.hasBefore === false
      ? `There was hardly any trading in ${sym} before this, so there's no normal hour to compare the move with.`
      : `Before the move, a typical hour saw ${typicalUsd(m.baselineHourlyVol)} of ${sym} traded.`,
    `${m.hasBefore === false ? "The" : "Then the"} price went from ${usd(r.move.fromPrice)} to ${usd(r.move.toPrice)}. The busiest hour saw ${usd(m.peakHourlyVol)}${m.hasBefore === false ? "" : `, ${times(m.volMultiple)} a typical one`}.`,
  ];
  for (const h of r.hypotheses.slice(0, 2)) story.push([`${h.title}.`, ...h.evidence, h.caveat].filter(Boolean).join(" "));
  if (r.ruledOut?.length) story.push(`Ruled out: ${r.ruledOut.map((c) => c.title.charAt(0).toLowerCase() + c.title.slice(1)).join(", ")}.`);
  if (Math.abs(r.move.retraceFromExtremePct) > 5) story.push(`Since the ${up ? "peak" : "low"}, the price has moved ${pctf(r.move.retraceFromExtremePct, 0)}.`);

  const spark = r.timeline.find((e) => e.kind === "ignition")?.t ?? r.move.startT;
  const walletsUnknown = r.unchecked?.some((c) => c.id === "wallets");
  return {
    headline,
    summary,
    story,
    openQuestions: [
      `Was there a trigger outside the market, like an announcement, a listing or a post, around ${when(spark)}?`,
      walletsUnknown
        ? "Who was trading during the move? The swap list doesn't go back far enough to say."
        : top?.id === "wallets"
          ? "Who are the top wallets, and are they linked to the team behind the token?"
          : "What made the first buyers or sellers act when they did?",
    ],
    engine: "rules",
  };
}

/** What the Ask page says without an AI: what happened, what explains it, and what was ruled out. */
export function plainAnswer(r: Evidence): string[] {
  const { summary, story } = rulesNarrative(r);
  const said = r.hypotheses[0]?.evidence[0];
  // The first two paragraphs of the story set the scene. The answer to "why" starts after them, and repeats the end of the summary.
  return [said ? summary.replace(` ${said}`, "") : summary, ...story.slice(2)];
}
