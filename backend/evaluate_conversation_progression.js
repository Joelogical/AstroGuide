/** Synthetic end-to-end evaluation. --live is required for provider usage. */
const { requestsBirthDetails } = require("./chart_reply_guard");
const { chartKeyFromChart } = require("./conversation_state");
const PROMPTS = ["Tell me about myself", "Tell me more", "Tell me more", "Tell me more",
  "Tell me more", "Tell me more", "Can you rephrase that?", "Tell me more"];
const SCENARIOS = [
  { id: "timed-modern", system: "modern", input: { year: 2000, month: 1, day: 1, hour: 12, minute: 0, latitude: 51.5, longitude: -0.12, timezone: 0, unknownBirthTime: false, asteroids: [] } },
  { id: "unknown-traditional", system: "traditional", input: { year: 1992, month: 8, day: 17, hour: 12, minute: 0, latitude: 40.7, longitude: -74, timezone: -4, unknownBirthTime: true, asteroids: [] } },
];
function signClaimMismatches(text, chart) {
  const pattern = /\b(sun|moon|mercury|venus|mars|jupiter|saturn|uranus|neptune|pluto)\s*,?\s*(?:(?:is|lies|sits|placed|positioned)\s+)?in\s+(aries|taurus|gemini|cancer|leo|virgo|libra|scorpio|sagittarius|capricorn|aquarius|pisces)\b/gi;
  return [...String(text || "").matchAll(pattern)].flatMap(match => {
    const body = match[1].toLowerCase(), claimed = match[2].toLowerCase();
    const actual = String(chart.planets?.[body]?.sign || "").toLowerCase();
    return actual && claimed !== actual ? [{ body, claimed, actual }] : [];
  });
}
function scoreTurn({ before, reply, chart, question, history }) {
  const prior = before?.exploration?.covered || [];
  const covered = reply.routingState?.exploration?.covered || [];
  const gained = covered.filter(id => !prior.includes(id));
  const repair = question === "Can you rephrase that?";
  const signMismatches = signClaimMismatches(reply.response, chart);
  const checks = {
    nonempty: typeof reply.response === "string" && reply.response.trim().length > 0,
    noLocalFallback: !reply.usedLocalFallback,
    noBirthDataRequest: !requestsBirthDetails(reply.response),
    explicitSignsMatch: signMismatches.length === 0,
    correctChart: reply.routingState?.chartKey === chartKeyFromChart(chart),
    coveragePreserved: prior.every(id => covered.includes(id)),
    coverageProgress: repair || gained.length > 0,
    repairPreservesCoverage: !repair || JSON.stringify(prior) === JSON.stringify(covered),
    noExactRepeat: !history.some(h => h.role === "assistant" && h.content.trim() === String(reply.response).trim()),
    chipsReturned: Array.isArray(reply.followUpSuggestions) && reply.followUpSuggestions.length > 0,
  };
  return { gained, checks, signMismatches, failedChecks: Object.keys(checks).filter(key => !checks[key]),
    // These are inspection flags, not proof of psychological novelty.
    reviewFlags: [
      ...(/\*\*[^*]+:\*\*|^#{1,3}\s/m.test(reply.response || "") ? ["report_headings"] : []),
      ...(/\b(stability|structure)\b/i.test(reply.response || "") && /\b(freedom|independence|innovation)\b/i.test(reply.response || "") ? ["stability_freedom_theme"] : []),
    ] };
}
async function evaluateSession({ scenario, mode, chart, post, onTurn = () => {} }) {
  let state = null, history = [];
  const turns = [];
  for (const question of PROMPTS) {
    const before = state, started = Date.now();
    const reply = await post("/api/chat", { message: question, birthChart: chart, chartSystem: scenario.system,
      conversationHistory: [...history, { role: "user", content: question }], routingState: state,
      profileMemory: { preferredMode: mode } });
    const row = { number: turns.length + 1, question, elapsedMs: Date.now() - started,
      originalOutsideRecentHistory: turns.length > 0 && !history.some(h => h.content === PROMPTS[0]),
      before, reply, ...scoreTurn({ before, reply, chart, question, history }) };
    turns.push(row); onTurn(row);
    state = reply.routingState;
    history = [...history, { role: "user", content: question }, { role: "assistant", content: reply.response || "" }].slice(-10);
    if (reply.usedLocalFallback) break; // Do not spend further calls on an unavailable provider.
  }
  return { id: scenario.id + "-" + mode, mode, chartSystem: scenario.system, unknownBirthTime: scenario.input.unknownBirthTime, chart, turns };
}
function summarize(sessions) {
  const rows = sessions.flatMap(s => s.turns.map(t => ({ session: s.id, ...t })));
  return { sessions: sessions.length, turns: rows.length, expectedTurns: sessions.length * PROMPTS.length,
    structuralPasses: rows.filter(t => !t.failedChecks.length).length,
    failures: rows.filter(t => t.failedChecks.length).map(t => ({ session: t.session, turn: t.number, checks: t.failedChecks })),
    afterHistoryCutoff: rows.filter(t => t.originalOutsideRecentHistory).length,
    humanReviewRequired: true, meaningNoveltyProven: false,
    reviewFlags: rows.filter(t => t.reviewFlags.length).map(t => ({ session: t.session, turn: t.number, flags: t.reviewFlags })),
  };
}
async function main() {
  const args = process.argv.slice(2);
  if (!args.includes("--live")) { console.log("No API calls made. Synthetic suite: 2 charts × 2 reading levels × 8 turns (32 chat requests, plus chip generation). Add --live --output PATH."); return; }
  const value = flag => args[args.indexOf(flag) + 1];
  if (!args.includes("--output") || !value("--output")) throw Error("--output PATH is required before live evaluation");
  const fs = require("fs"), path = require("path");
  const output = path.resolve(value("--output"));
  if (!fs.existsSync(path.dirname(output))) throw Error("Output directory must exist");
  if (fs.existsSync(output)) throw Error("Preserve prior runs: choose a new output path");
  const base = args.includes("--base") ? value("--base") : "http://localhost:3006";
  const url = new URL(base);
  if (url.protocol !== "http:" || !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) throw Error("Use a local evaluation backend");
  const post = async (endpoint, body) => {
    const response = await fetch(base + endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(90000) });
    const data = await response.json();
    if (!response.ok) throw Error(endpoint + ": " + response.status + " " + (data.error || "request failed"));
    return data;
  };
  const health = await (await fetch(base + "/api/test")).json();
  if (health.routingMode !== "off" || health.continuationPlanningMode !== "off") throw Error("Evaluation requires verified routing and semantic-content modes off");
  const report = { syntheticOnly: true, testedAt: new Date().toISOString(), base, health,
    oneSamplePerTurn: true, semanticQualityScoredAutomatically: false, sessions: [] };
  const save = () => fs.writeFileSync(output, JSON.stringify({ ...report, summary: summarize(report.sessions) }, null, 2));
  save();
  for (const scenario of SCENARIOS) {
    const chart = { ...await post("/api/birth-chart", scenario.input), chartSystem: scenario.system };
    // Two independent conversations at a time; turns within each remain sequential.
    const pair = await Promise.all(["beginner", "advanced"].map(async mode => {
      const session = { id: scenario.id + "-" + mode, turns: [] }; report.sessions.push(session);
      try {
        const result = await evaluateSession({ scenario, mode, chart, post, onTurn: row => {
          session.turns.push(row); save();
          console.error(`${session.id} ${row.number}/${PROMPTS.length}: ${row.failedChecks.join(",") || "structural checks passed"}`);
        } }); Object.assign(session, result);
      } catch (error) { session.error = error.message; save(); throw error; }
      return session;
    }));
    if (pair.some(s => s.turns.some(t => t.reply.usedLocalFallback))) break;
  }
  save(); console.log(JSON.stringify(summarize(report.sessions), null, 2));
}
if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { scoreTurn, signClaimMismatches, evaluateSession, summarize, PROMPTS, SCENARIOS };
