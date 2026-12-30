const assert = require("assert");
const { scoreTurn, signClaimMismatches, evaluateSession, summarize, PROMPTS } = require("../evaluate_conversation_progression");
const { chartKeyFromChart } = require("../conversation_state");
const { timedChart } = require("./fixtures");
module.exports = async function () {
  const chart = timedChart(), state = { chartKey: chartKeyFromChart(chart), exploration: { covered: ["placement:saturn"] } };
  assert.equal(signClaimMismatches("Your Jupiter is in Gemini.",chart).length,1);
  assert.equal(signClaimMismatches("Jupiter in Sagittarius supports this observation.",chart).length,0);
  const reply = { response: "Saturn is in Capricorn; this is a developed observation from the loaded chart.", routingState: state, followUpSuggestions: ["Want a concrete example?"] };
  const repeated = scoreTurn({ before: state, reply, chart, question: "Tell me more", history: [{ role:"assistant",content:reply.response }] });
  assert.ok(repeated.failedChecks.includes("coverageProgress"));
  assert.ok(repeated.failedChecks.includes("noExactRepeat"));
  const repaired = scoreTurn({ before: state, reply, chart, question: "Can you rephrase that?", history: [] });
  assert.equal(repaired.checks.repairPreservesCoverage,true);
  assert.equal(repaired.checks.coverageProgress,true);
  let calls = 0;
  const session = await evaluateSession({ scenario: { id:"test",system:"modern",input:{unknownBirthTime:false} }, mode:"beginner",chart,
    post: async (endpoint, body) => {
      assert.equal(endpoint,"/api/chat");
      assert.ok(body.conversationHistory.length <= 11);
      calls++;
      return { ...reply, response:"A distinct synthetic reply number " + calls + " about the chart and its context.",
        routingState:{...state,exploration:{covered:body.message==="Can you rephrase that?" ? body.routingState.exploration.covered : [...(body.routingState?.exploration?.covered||[]),"test:"+calls]}} };
    } });
  assert.equal(calls,PROMPTS.length);
  assert.ok(session.turns.at(-1).originalOutsideRecentHistory);
  const summary = summarize([session]);
  assert.equal(summary.humanReviewRequired,true);
  assert.equal(summary.meaningNoveltyProven,false);
};
