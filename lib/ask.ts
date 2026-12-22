import { ANALYST_RULES, chat } from "./ai";
import { investigate } from "./engine";
import { global, trendingPools } from "./cg";
import { narrativeRadar } from "./radar";
import { pctf, usd } from "./format";
import type { Report } from "./types";

const BASE58 = /[1-9A-HJ-NP-Za-km-z]{32,44}/;
const STOP = new Set(
  "WHY WHAT WHO HOW WHEN IS ARE THE A AN AND OR TO OF IN ON FOR DID DOES DO THIS THAT TOKEN COIN PUMP DUMP UP DOWN SOL USD USDC AI DEPIN NFT DEFI MEME MEMES TODAY NOW I ME MY IT ITS".split(
    " "
  )
);

function heuristicToken(q: string): string | null {
  const addr = q.match(BASE58)?.[0];
  if (addr) return addr;
  const dollar = q.match(/\$([A-Za-z0-9]{2,12})/)?.[1];
  if (dollar) return dollar;
  const caps = q.match(/\b[A-Z][A-Z0-9]{1,9}\b/g)?.filter((w) => !STOP.has(w));
  if (caps?.length) return caps[0];
  return null;
}

async function extractToken(q: string): Promise<string | null> {
  const h = heuristicToken(q);
  if (h) return h;
  const out = await chat(
    [
      { role: "system", content: "Extract the single crypto token the user is asking about. Reply JSON {\"token\": string|null}. Use the ticker or name exactly as written. null if the question is about the market, sectors or narratives in general." },
      { role: "user", content: q },
    ],
    { json: true, maxTokens: 60 }
  );
  try {
    const t = out ? JSON.parse(out).token : null;
    return t && typeof t === "string" ? t : null;
  } catch {
    return null;
  }
}

export type AskResult = { answer: string[]; report?: Report; mode: "token" | "market"; engine: "ai" | "rules" };

export async function ask(question: string, history: { role: "user" | "assistant"; content: string }[] = []): Promise<AskResult> {
  const token = await extractToken(question);

  if (token) {
    try {
      const report = await investigate(token);
      const out = await chat(
        [
          { role: "system", content: ANALYST_RULES },
          ...history.slice(-6),
          {
            role: "user",
            content: `Question: ${question}\n\nInvestigation file:\nHeadline: ${report.narrative.headline}\nSummary: ${report.narrative.summary}\nTimeline:\n${report.timeline
              .map((e) => `- ${new Date(e.t).toISOString().slice(0, 16)}Z ${e.title}: ${e.detail}`)
              .join("\n")}\nExplanations that fit:\n${report.hypotheses.map((h) => `- ${h.title} (${h.confidence}): ${h.evidence.join(" ")} ${h.caveat ?? ""}`).join("\n") || "- none"}\nRuled out:\n${(report.ruledOut ?? []).map((c) => `- ${c.title}: ${c.reason}`).join("\n") || "- none"}\nCouldn't check:\n${(report.unchecked ?? []).map((c) => `- ${c.title}: ${c.reason}`).join("\n") || "- none"}\nFlags: ${report.flags.map((f) => f.title).join(", ") || "none"}\n\nAnswer the question directly in 2-4 short paragraphs, citing numbers. Separate paragraphs with a blank line.`,
          },
        ],
        { maxTokens: 600 }
      );
      const answer = out ? out.split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean) : [report.narrative.summary, ...report.narrative.story.slice(0, 2)];
      return { answer, report, mode: "token", engine: out ? "ai" : "rules" };
    } catch (e: any) {
      // fall through to market mode with a note
      if (!/couldn't find/i.test(e?.message || "")) throw e;
    }
  }

  const [radar, pools, g] = await Promise.all([narrativeRadar(), trendingPools("24h").catch(() => []), global().catch(() => null)]);
  const ctx = `Global: mcap ${g ? usd(g.marketCap) : "?"} (${g ? pctf(g.change24) : "?"} 24h), BTC dominance ${g?.btcDom.toFixed(1)}%.
Top narratives by momentum (name, 24h mcap change, volume/mcap, momentum 0-100):
${radar.slice(0, 12).map((n) => `- ${n.name}: ${pctf(n.change24)}, turnover ${(n.turnover * 100).toFixed(1)}%, momentum ${n.momentum}${n.trendingBoost ? ", trending in searches" : ""}`).join("\n")}
Weakest narratives:
${radar.slice(-5).map((n) => `- ${n.name}: ${pctf(n.change24)}`).join("\n")}
Trending Solana pools (24h):
${pools.slice(0, 10).map((p) => `- $${p.base?.symbol}: ${pctf(p.change.h24)}, vol ${usd(p.volume.h24)}, liq ${usd(p.liquidity)}`).join("\n")}`;

  const out = await chat(
    [
      { role: "system", content: ANALYST_RULES },
      ...history.slice(-6),
      { role: "user", content: `Question: ${question}\n\nMarket data right now:\n${ctx}\n\nAnswer in 2-4 short paragraphs with numbers. Separate paragraphs with a blank line. If the question names a token not in the data, say you couldn't find it on Solana.` },
    ],
    { maxTokens: 600 }
  );
  if (out) return { answer: out.split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean), mode: "market", engine: "ai" };

  const top = radar.slice(0, 5);
  return {
    mode: "market",
    engine: "rules",
    answer: [
      token ? `I couldn't find a Solana pool for "${token}", so here's the market-wide picture instead.` : "Here's where capital is moving right now.",
      `Strongest narratives: ${top.map((n) => `${n.name} (${pctf(n.change24)})`).join(", ")}.`,
      `Hottest Solana pools: ${pools.slice(0, 5).map((p) => `$${p.base?.symbol} ${pctf(p.change.h24, 0)}`).join(", ")}. Type a ticker like $BONK to open a full investigation.`,
    ],
  };
}
