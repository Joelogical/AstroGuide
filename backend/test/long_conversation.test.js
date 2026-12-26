const assert = require("node:assert/strict");
const { timedChart, traditionalChart, unknownTimeChart } = require("./fixtures");
const { ensureArchitecture } = require("../chart_architecture");
const { routeChatIntent } = require("../intent_router");
const { nextConversationState, validateConversationState } = require("../conversation_state");
const { selectInterpretiveDepth } = require("../interpretive_depth");
const { aspectThread } = require("../aspect_thread");

function session(chart) {
  let history = [], saved;
  const architecture = ensureArchitecture(chart);
  return message => {
    const previous = validateConversationState(saved, chart);
    const turns = [...history, { role: "user", content: message }];
    const route = routeChatIntent({ message, history: turns, validatedState: previous, chartAvailable: true });
    const depth = selectInterpretiveDepth({ message, route, architecture, chart, previous });
    const thread = aspectThread(message, route.priorConversation, chart, previous);
    saved = JSON.parse(JSON.stringify(nextConversationState(route, chart, previous, depth, null, thread)));
    history = [...turns, { role: "assistant", content: "Synthetic reply." }].slice(-10);
    return { depth, thread, saved, history };
  };
}

module.exports = function () {
  const chart = timedChart();
  const mars = "Interpret my Mars in Aries in house 4.";
  const house = "Interpret house 4 with Aries on the cusp.";
  const angle = "Interpret my Ascendant in Capricorn.";
  const send = session(chart);
  const opened = send(mars);
  const more = send("Tell me more");
  const home = send(house);
  const asc = send(angle);
  const contact = send("Sun square Mars");
  for (let i = 0; i < 6; i++) {
    const { depth } = send("Tell me more");
    assert.equal(depth.subjectKey, contact.depth.subjectKey);
    assert.ok(depth.presented.every(id => !depth.alreadyCovered.includes(id)));
  }
  const next = send("Moon square Mars");
  assert.match(next.thread?.instruction || "", /Shared point: Mars/);
  assert.ok(!next.history.some(t => t.content === mars));
  for (const [message, earlier] of [[mars, more], [house, home], [angle, asc], ["Mars square Sun", contact]]) {
    const { depth } = send(message);
    assert.equal(depth.subjectKey, earlier.depth.subjectKey);
    assert.ok(earlier.depth.covered.every(id => depth.alreadyCovered.includes(id)), message);
    assert.ok(depth.presented.every(id => !depth.alreadyCovered.includes(id)), message);
  }
  const before = send("Tell me more");
  const repair = send("Can you rephrase that?");
  assert.deepEqual(repair.depth.covered, before.depth.covered);
  assert.equal(repair.depth.turn, "clarify");
  assert.equal(validateConversationState(repair.saved, traditionalChart()), null);
  assert.equal(validateConversationState(repair.saved, unknownTimeChart()), null);
  assert.equal(validateConversationState(repair.saved, { ...chart, houseSystem: "equal" }), null);
  assert.deepEqual(session(chart)(mars).depth.covered, opened.depth.covered);
  send("Sun square Mars");
  send("Tell me more");
  assert.match(send("Moon square Mars").thread.instruction, /Shared point: Mars/);
  send("What about my career?");
  assert.equal(send("Sun square Mars").thread, null);
  for (let i = 1; i <= 12; ++i) send("House " + i);
  const last = send("Venus").saved;
  assert.equal(last.recentCoverage.length, 12);
  assert.equal(new Set(last.recentCoverage.map(r => r.subjectKey)).size, 12);
  assert.ok(!last.recentCoverage.some(r => r.subjectKey === "planet:mars"));
  const invalid = { ...last, recentCoverage: [null, { ...opened.depth.coverage, covered: ["invalid"] }] };
  assert.equal(validateConversationState(invalid, chart).recentCoverage, undefined);
  assert.equal(send(mars).depth.turn, "initial");
  for (const other of [traditionalChart(), unknownTimeChart()]) {
    const step = session(other);
    const start = step("Sun square Mars");
    for (let i = 0; i < 7; i++) step("Tell me more");
    const linked = step("Moon square Mars");
    assert.match(linked.thread.instruction, /Shared point: Mars/);
    const back = step("Mars square Sun");
    assert.ok(start.depth.covered.every(id => back.depth.alreadyCovered.includes(id)));
  }
};
