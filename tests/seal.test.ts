import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { MEMO_PREFIX, SavedReport, SealTx, readSeal, sealHash, sealHashV1, slim } from "../lib/seal";

const report = (): SavedReport => ({
  v: 2,
  id: "TEST-1",
  createdAt: 1797963744879,
  network: "solana",
  token: { name: "Test", symbol: "TEST", mint: "Mint", image: null, categories: ["Meme"] },
  pool: { address: "Pool", name: "TEST / SOL", dex: "raydium", createdAt: null, liquidity: 57177.5146, fdv: 767282.99337151, marketCap: null, priceUsd: 0.0007649595065376355 },
  move: { direction: "up", pct: 40, startT: 1, endT: 2, hours: 1, fromPrice: 1, toPrice: 1.4, retraceFromExtremePct: -3 },
  metrics: { change24: 1, volume24: 2, baselineHourlyVol: 3, peakHourlyVol: 4, volMultiple: 5, solChangeDuringMove: 6, buyShare24: 7, volToLiquidity: 8, holders: 9, top10Pct: 10, swaps: { swaps: 300, wallets: 175, hours: 3.79, top5: 0.28 } },
  timeline: [{ t: 1, kind: "whale", title: "Large buy", detail: "$5.0K by AAAA…BBBB.", severity: "signal" }],
  hypotheses: [{ id: "depth", title: "It didn't take much money", confidence: "strong", evidence: ["About $26K."], caveat: "An estimate." }],
  ruledOut: [{ id: "market", title: "The wider market", reason: "SOL moved +2.8%." }],
  unchecked: [{ id: "wallets", title: "A few wallets", reason: "The swap list only goes back 3.8 hours." }],
  unusual: { bigger: 10, of: 10 },
  peers: [{ symbol: "JUP", mint: "J", change: 1.234567 }],
  flags: [{ title: "Mint authority active", detail: "More supply can still be minted.", level: "risk" }],
  series: Array.from({ length: 168 }, (_, k) => ({ t: k * 3.6e6, c: 0.000123456789 * (k + 1), v: 1234.56789 * k })),
  narrative: { headline: "H", summary: "S", story: ["One.", "Two."], openQuestions: ["Q?"], engine: "rules" },
  disclaimer: "D",
});

describe("the seal", () => {
  const edits: Record<string, (r: SavedReport) => void> = {
    "the wallet share": (r) => (r.metrics.swaps!.top5 = 0.04),
    "the holder count": (r) => (r.metrics.holders = 99999),
    "a line of evidence": (r) => (r.hypotheses[0].evidence[0] = "About $2M."),
    "a caveat": (r) => delete r.hypotheses[0].caveat,
    "what was ruled out": (r) => (r.ruledOut = []),
    "what couldn't be checked": (r) => (r.unchecked = []),
    "a comparison token": (r) => (r.peers![0].change = 90),
    "who made a large trade": (r) => (r.timeline[0].detail = "$900K by CCCC…DDDD."),
    "the risk flags": (r) => (r.flags = []),
    "the summary": (r) => (r.narrative.summary = "Something else."),
    "the story": (r) => (r.narrative.story[1] = "Something else."),
    "the chart": (r) => (r.series[0].c *= 2),
    "the disclaimer": (r) => (r.disclaimer = ""),
    "the size of the move": (r) => (r.move.pct = 400),
  };
  for (const [what, edit] of Object.entries(edits))
    test(`breaks if someone edits ${what}`, async () => {
      const r = report();
      edit(r);
      assert.notEqual(await sealHash(r), await sealHash(report()));
    });

  test("survives sharing: thinning the chart and a trip through JSON don't change it", async () => {
    const shared = JSON.parse(JSON.stringify(slim(report())));
    assert.ok(shared.series.length < 90);
    assert.equal(await sealHash(shared), await sealHash(report()));
    assert.deepEqual(slim(shared), shared);
  });
  test("doesn't depend on the order of the fields, or on the proof itself", async () => {
    const r = report();
    const shuffled = Object.fromEntries(Object.entries(r).reverse()) as SavedReport;
    assert.equal(await sealHash({ ...shuffled, proof: { v: 2, sig: "s", hash: "h", cluster: "devnet", signer: "w", at: 1 } }), await sealHash(r));
  });
  test("still recognises the old partial seals", async () => {
    const r = report();
    const before = await sealHashV1(r);
    r.metrics.holders = 1;
    assert.equal(await sealHashV1(r), before, "version 1 never covered this, which is why it's labelled as partial");
  });
});

describe("checking a seal", () => {
  const sealed = async () => {
    const r = report();
    const hash = await sealHash(r);
    r.proof = { v: 2, sig: "sig", hash, cluster: "devnet", signer: "ClaimedWallet", at: 1 };
    const tx: SealTx = { logs: ["Program Memo invoke [1]", `Program log: Memo (len 80): "${MEMO_PREFIX[2]}${hash}:TEST"`], signer: "RealWallet", at: 1797963744000 };
    return { r, tx };
  };
  test("passes when nothing changed, and names the wallet and time from Solana", async () => {
    const { r, tx } = await sealed();
    assert.deepEqual(await readSeal(r, async () => tx), { status: "ok", partial: false, by: "RealWallet", at: 1797963744000 });
  });
  test("fails when the wallet numbers are changed and the story rewritten", async () => {
    const { r, tx } = await sealed();
    r.metrics.swaps!.top5 = 0.04;
    r.narrative.story = ["Nothing to see here."];
    assert.deepEqual(await readSeal(r, async () => tx), { status: "changed" });
  });
  test("fails when an edited report brings its own matching fingerprint", async () => {
    const { r, tx } = await sealed();
    r.metrics.holders = 1;
    r.proof!.hash = await sealHash(r);
    assert.deepEqual(await readSeal(r, async () => tx), { status: "changed" });
  });
  test("tells a missing proof from an unreachable network", async () => {
    const { r } = await sealed();
    assert.deepEqual(await readSeal(r, async () => null), { status: "missing" });
    assert.deepEqual(await readSeal(r, async () => Promise.reject(new Error("timeout"))), { status: "offline" });
  });
  test("labels an old seal as partial", async () => {
    const r = report();
    const hash = await sealHashV1(r);
    r.proof = { sig: "sig", hash, cluster: "devnet", signer: "W", at: 1 };
    const s = await readSeal(r, async () => ({ logs: [`Program log: Memo (len 80): "${MEMO_PREFIX[1]}${hash}:TEST"`], signer: "W", at: null }));
    assert.deepEqual(s, { status: "ok", partial: true, by: "W", at: null });
  });
});
