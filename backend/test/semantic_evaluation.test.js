const assert = require("assert");
const { scoreCase, summarize, evaluateCases } = require("../evaluate_semantic_shadow");
const { broaderCases } = require("../semantic_shadow_cases");

module.exports = async function () {
  const cases = broaderCases();
  assert.equal(new Set(cases.map(c => c.id)).size, cases.length);
  const expected = { status: "proposal", action: "clarify_previous", subjectKey: "planet:saturn" };
  const wrong = { status: "proposal", proposal: { action: "clarify_previous", subjectKey: "planet:venus" } };
  assert.equal(scoreCase(expected, wrong).matched, false);
  assert.equal(scoreCase({ subjectKey: null }, { status: "proposal" }).matched, false);
  assert.equal(scoreCase({ status: "skipped" }, { status: "skipped" }).matched, true);
  const summary = summarize([
    { category: "bypass", matched: true, result: { status: "skipped" }, elapsedMs: 0 },
    { id: "failed", category: "repair", matched: false, result: wrong, elapsedMs: 10 },
  ]);
  assert.deepEqual(summary.bypass, { passed: 1, total: 1 });
  assert.deepEqual(summary.semantic, { passed: 0, total: 1, observed: 1, unexpectedSkips: 0 });
  const rows = [];
  const evaluated = await evaluateCases(cases.slice(-1), { observe: async input => {
    assert.ok(Object.hasOwn(input, "generalQuestion"));
    return { status: "skipped" };
  } }, row => rows.push(row));
  assert.equal(evaluated.results.length, 1);
  assert.equal(rows.length, 1);
};
