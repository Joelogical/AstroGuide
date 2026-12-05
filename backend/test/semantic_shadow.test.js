const assert = require("assert");
const {
  shadowConfiguration, buildShadowInput, proposalSchema, proposalValidationError, validateProposal, createSemanticShadow,
} = require("../semantic_shadow");
const { routeChatIntent } = require("../intent_router");
const { conversationStateFromRoute, nextConversationState } = require("../conversation_state");
const { timedChart, unknownTimeChart, traditionalChart } = require("./fixtures");

function sample(chart = timedChart()) {
  const state = conversationStateFromRoute(routeChatIntent({ message: "Saturn Capricorn" }), chart);
  const input = { message: "Could you unpack that a little?", history: [], chart, validatedState: state };
  input.deterministicRoute = routeChatIntent({ message: input.message, history: [], validatedState: state });
  return input;
}
function proposal(context, extra = {}) {
  return { schemaVersion: 1, requestId: context.requestId, chartToken: context.chartToken,
    action: "clarify_previous", primaryIntent: "PLACEMENT", subjectPolicy: "inherit", subjectKey: "planet:saturn",
    scope: "natal", lifeTopic: null, requestedDimension: null, needsClarification: false,
    evidence: "unpack", ...extra };
}
function fakeClient(makeValue) {
  return { chat: { completions: { create: async (args, options) => {
    const context = JSON.parse(args.messages.at(-1).content);
    const value = await makeValue(context, args, options);
    return { choices: [{ finish_reason: "stop", message: { content: typeof value === "string" ? value : JSON.stringify(value) } }] };
  } } } };
}

module.exports = async function () {
  assert.equal(shadowConfiguration().enabled, false);
  assert.equal(shadowConfiguration({ SEMANTIC_ROUTING_MODE: "active" }).enabled, false);
  assert.equal(shadowConfiguration({ SEMANTIC_ROUTING_MODE: "shadow" }).enabled, true);
  let called = 0;
  const off = createSemanticShadow({ client: fakeClient(() => { called++; }) });
  assert.equal((await off.observe(null)).status, "disabled");
  assert.equal(called, 0);

  const input = sample(), before = JSON.stringify(input);
  const context = buildShadowInput(input);
  assert.ok(validateProposal(proposal(context), context));
  const topical = buildShadowInput({ ...input, message: "And in close partnerships?" });
  assert.equal(topical.explicitSubject, null);
  assert.equal(proposalSchema(topical).properties.action.enum.includes("select_subject"), false);
  assert.ok(validateProposal(proposal(topical, { action: "continue", lifeTopic: "relationships", evidence: "partnerships" }), topical));
  assert.equal(validateProposal(proposal(topical, { action: "select_subject", subjectPolicy: "explicit", subjectKey: "house:7", evidence: "" }), topical), null);
  const wholeState = conversationStateFromRoute(routeChatIntent({ message: "Tell me about my chart" }), input.chart);
  const whole = buildShadowInput({ ...input, validatedState: wholeState });
  assert.equal(whole.currentSubject, "chart:whole");
  const personalState = conversationStateFromRoute(routeChatIntent({ message: "Tell me about myself" }), input.chart);
  const personal = buildShadowInput({ ...input, validatedState: personalState });
  assert.equal(personal.currentSubject, "chart:whole");
  assert.ok(validateProposal(proposal(personal, { subjectKey: "chart:whole", primaryIntent: "PERSONAL_SYNTHESIS" }), personal));
  assert.equal(validateProposal(proposal(personal, { subjectKey: "chart:whole", primaryIntent: "CHART_ANALYSIS" }), personal), null);
  assert.ok(validateProposal(proposal(whole, { subjectKey: "chart:whole", primaryIntent: "CHART_ANALYSIS" }), whole));
  assert.equal(proposalValidationError(proposal(whole, { subjectKey: "chart:whole" }), whole), "subject_intent");
  let retainedWhole = wholeState;
  let coherentHistory = [
    { role: "user", content: "Tell me about my chart" },
    { role: "assistant", content: "The overall reading combines the chart's major themes." },
  ];
  for (let turn = 0; turn < 7; turn++) {
    const message = "Could you put the overall explanation into everyday language?";
    const current = buildShadowInput({ ...input, message, history: coherentHistory, validatedState: retainedWhole });
    assert.equal(current.currentSubject, "chart:whole");
    assert.equal(current.currentIntent, "CHART_ANALYSIS");
    assert.ok(validateProposal(proposal(current, { subjectKey: "chart:whole", primaryIntent: "CHART_ANALYSIS", evidence: "everyday language" }), current));
    const deterministic = routeChatIntent({ message: "What else stands out in the overall picture?", history: coherentHistory, validatedState: retainedWhole });
    retainedWhole = nextConversationState(deterministic, input.chart, retainedWhole);
    coherentHistory = [...coherentHistory, { role: "user", content: message },
      { role: "assistant", content: "Here is a simpler explanation of the overall chart themes." }].slice(-10);
  }
  assert.equal(coherentHistory.some(h => h.content === "Tell me about my chart"), false);
  const absent = buildShadowInput({ ...input, validatedState: null });
  assert.equal(validateProposal(proposal(absent, { subjectKey: "chart:whole", primaryIntent: "CHART_ANALYSIS" }), absent), null);
  for (const bad of [
    { requestId: "stale" }, { chartToken: "wrong-chart" }, { subjectKey: "planet:made-up" },
    { subjectKey: "planet:venus" }, { subjectPolicy: "none" }, { primaryIntent: "ASPECT" },
    { requestedDimension: "configuration" }, { scope: "general" }, { evidence: "invented evidence" },
    { needsClarification: "yes" }, { unsafeExtraField: "injection" },
  ]) assert.equal(validateProposal(proposal(context, bad), context), null, JSON.stringify(bad));
  assert.equal(validateProposal({}, context), null);
  assert.equal(validateProposal([], context), null);
  assert.ok(validateProposal(proposal(context, { action: "general_question", primaryIntent: null,
    subjectPolicy: "none", subjectKey: null, scope: "general", evidence: "" }), context));
  assert.equal(validateProposal(proposal(context, { action: "general_question",
    subjectPolicy: "none", subjectKey: null, scope: "general" }), context), null);

  const unknown = buildShadowInput(sample(unknownTimeChart()));
  assert.equal(unknown.allowedSubjects.some(k => /^(house|angle):/.test(k)), false);
  const traditional = buildShadowInput(sample(traditionalChart()));
  assert.equal(traditional.allowedSubjects.includes("planet:uranus"), false);
  assert.equal(traditional.allowedSubjects.some(k => k.includes("uranus")), false);
  const long = buildShadowInput({ ...input, message: "x".repeat(5000),
    history: new Array(40).fill({ role: "user", content: "y".repeat(5000) }) });
  assert.equal(long.message.length, 1000);
  assert.equal(long.history.length, 10);
  assert.equal(long.history[0].content.length, 600);
  assert.equal(Object.hasOwn(long, "birthData"), false);

  const records = [];
  const shadow = createSemanticShadow({
    env: { SEMANTIC_ROUTING_MODE: "shadow", SEMANTIC_SHADOW_MAX_CALLS: "2" },
    onRecord: r => records.push(r),
    client: fakeClient((ctx, args, options) => {
      called++;
      assert.equal(args.response_format.json_schema.strict, true);
      assert.equal(options.maxRetries, 0);
      assert.ok(options.signal);
      return proposal(ctx);
    }),
  });
  assert.equal((await shadow.observe(input)).status, "proposal");
  assert.equal(JSON.stringify(input), before);
  assert.equal(records.length, 1);
  assert.equal(JSON.stringify(records).includes("unpack"), false);
  assert.equal((await shadow.observe(input)).status, "proposal");
  assert.equal((await shadow.observe(input)).status, "budget_exhausted");
  assert.equal(called, 2);
  for (const deterministicRoute of [{ factual: true }, { secondaryIntent: "PREDICTION" }, { clickedAspect: {} }, { explicitSubject: "venus" }]) {
    assert.equal((await shadow.observe({ ...input, deterministicRoute })).status, "skipped");
  }
  assert.equal((await shadow.observe({ ...input, message: "Tell me more" })).status, "skipped");
  assert.equal((await shadow.observe({ ...input, generalQuestion: true })).status, "skipped");

  const env = { SEMANTIC_ROUTING_MODE: "shadow", SEMANTIC_SHADOW_TIMEOUT_MS: "100" };
  const invalid = createSemanticShadow({ env, client: fakeClient(() => "not JSON") });
  assert.deepEqual(await invalid.observe(input), { status: "invalid", reason: "invalid_json" });
  const abstain = createSemanticShadow({ env, client: fakeClient(ctx => proposal(ctx, {
    action: "abstain", primaryIntent: null, subjectPolicy: "none", subjectKey: null, scope: "unclear", evidence: "",
  })) });
  assert.equal((await abstain.observe(input)).status, "abstain");
  const failed = createSemanticShadow({ env, client: fakeClient(() => { throw Error("secret provider error"); }) });
  assert.deepEqual(await failed.observe(input), { status: "error" });

  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const slow = createSemanticShadow({ env, client: fakeClient(async ctx => { await gate; return proposal(ctx); }) });
  const pending = slow.observe(input);
  assert.equal((await slow.observe(input)).status, "busy");
  assert.equal((await pending).status, "timeout");
  release();
  assert.equal(JSON.stringify(input), before);
  const zero = createSemanticShadow({ env: { ...env, SEMANTIC_SHADOW_MAX_CALLS: "0" }, client: fakeClient(() => { throw Error("no call allowed"); }) });
  assert.equal((await zero.observe(input)).status, "budget_exhausted");

  // A profile switch, a newer turn on the same chart, or cancellation must
  // discard a delayed proposal, even if its chart/request tokens still match.
  for (const invalidate of ["profile", "turn", "abort", "throw"]) {
    let currentProfile = "a", currentTurn = 1, failedGuard = false, finish;
    const controller = new AbortController();
    const wait = new Promise(resolve => { finish = resolve; });
    const logged = [];
    const guarded = createSemanticShadow({ env, onRecord: r => logged.push(r),
      client: fakeClient(async ctx => { await wait; return proposal(ctx); }) });
    const pendingGuarded = guarded.observe({ ...input, signal: controller.signal,
      isCurrent: () => { if (failedGuard) throw Error("guard unavailable"); return currentProfile === "a" && currentTurn === 1; } });
    if (invalidate === "profile") currentProfile = "b";
    if (invalidate === "turn") currentTurn++;
    if (invalidate === "abort") controller.abort();
    if (invalidate === "throw") failedGuard = true;
    finish();
    assert.deepEqual(await pendingGuarded, { status: "stale" });
    assert.equal(logged[0].action, null);
    assert.equal(logged[0].status, "stale");
    assert.equal((await guarded.observe({ ...input, isCurrent: () => false })).status, "stale");
  }
};
