/** Explicit opt-in, synthetic-data-only smoke evaluation. Never enables app routing. */
if (!process.argv.includes("--live")) {
  console.log("No API calls made. To evaluate synthetic cases: node backend/evaluate_semantic_shadow.js --live");
  process.exit(0);
}
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });
const { createSemanticShadow } = require("./semantic_shadow");
const { routeChatIntent } = require("./intent_router");
const { conversationStateFromRoute } = require("./conversation_state");
const { timedChart } = require("./test/fixtures");
const chart = timedChart();
const state = conversationStateFromRoute(routeChatIntent({ message: "Saturn Capricorn" }), chart);
const history = [
  { role: "user", content: "Tell me about my Saturn in Capricorn." },
  { role: "assistant", content: "Saturn is in Capricorn in the first house. Its placement and aspects can be explored separately." },
];
const cases = [
  { message: "Could you unpack that a little?", expectedAction: "clarify_previous", state, history },
  { message: "That seems contradictory.", expectedAction: "clarify_previous", state, history },
  { message: "I'm not sure I follow.", expectedAction: "clarify_previous", state, history },
  { message: "What about the other part?", expectedAction: "abstain", state: null, history: [] },
];
const observer = createSemanticShadow({
  client: require("./openai_service"),
  env: { SEMANTIC_ROUTING_MODE: "shadow", SEMANTIC_SHADOW_TIMEOUT_MS: "10000", SEMANTIC_SHADOW_MAX_CALLS: String(cases.length) },
});
(async function () {
  const results = [];
  for (const item of cases) {
    const deterministicRoute = routeChatIntent({ message: item.message, history: item.history, validatedState: item.state });
    const result = await observer.observe({ message: item.message, history: item.history, chart, validatedState: item.state, deterministicRoute });
    results.push({ message: item.message, expectedAction: item.expectedAction, deterministicIntent: deterministicRoute.primaryIntent,
      matched: result.proposal?.action === item.expectedAction, result });
  }
  console.log(JSON.stringify({ syntheticOnly: true, observationOnly: true, results }, null, 2));
})().catch(() => { console.error("Synthetic semantic evaluation failed; app routing was not changed."); process.exitCode = 1; });
