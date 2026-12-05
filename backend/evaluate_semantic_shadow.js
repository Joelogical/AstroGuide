/** Explicit opt-in evaluation, synthetic data only. Never enables app routing. */
const { routeChatIntent } = require('./intent_router');
const { isGeneralAstrologyQuestion } = require('./general_question');
const { createSemanticShadow } = require('./semantic_shadow');
const { broaderCases, smokeCases, freshCases } = require('./semantic_shadow_cases');

function scoreCase(expected, result) {
  const actual = { status: result.status, ...result.proposal };
  const mismatches = Object.entries(expected).filter(([key, value]) => actual[key] !== value)
    .map(([key, value]) => ({ field: key, expected: value, actual: actual[key] ?? null }));
  return { matched: mismatches.length === 0, mismatches };
}

function summarize(results) {
  const bypass = results.filter(r => r.category === 'bypass');
  const modelCases = results.filter(r => r.category !== 'bypass');
  const observed = modelCases.filter(r => ['proposal', 'abstain', 'invalid', 'error', 'timeout'].includes(r.result.status));
  const statuses = {};
  for (const row of results) statuses[row.result.status] = (statuses[row.result.status] || 0) + 1;
  const latencies = observed.map(r => r.elapsedMs).sort((a, b) => a - b);
  return {
    total: results.length,
    bypass: { passed: bypass.filter(r => r.matched).length, total: bypass.length },
    semantic: { passed: modelCases.filter(r => r.matched).length, total: modelCases.length,
      observed: observed.length, unexpectedSkips: modelCases.filter(r => r.result.status === 'skipped').length },
    statuses,
    latencyMs: latencies.length ? {
      median: (latencies[Math.floor((latencies.length - 1) / 2)] + latencies[Math.floor(latencies.length / 2)]) / 2,
      max: latencies.at(-1), exceedingDefault2500ms: latencies.filter(ms => ms > 2500).length,
    } : null,
    failures: results.filter(r => !r.matched).map(r => ({ id: r.id, message: r.message, mismatches: r.mismatches })),
  };
}

async function evaluateCases(cases, observer, onResult = () => {}) {
  const results = [];
  for (const item of cases) {
    const deterministicRoute = routeChatIntent({ message: item.message, history: item.history, validatedState: item.state });
    const generalQuestion = isGeneralAstrologyQuestion({ message: item.message, validatedState: item.state });
    const started = Date.now();
    const result = await observer.observe({ message: item.message, history: item.history, chart: item.chart,
      validatedState: item.state, deterministicRoute, generalQuestion });
    const row = { id: item.id, category: item.category, message: item.message, expected: item.expected,
      deterministicIntent: deterministicRoute.primaryIntent, elapsedMs: Date.now() - started, ...scoreCase(item.expected, result), result };
    results.push(row);
    onResult(row);
  }
  return { summary: summarize(results), results };
}

async function main() {
  const args = process.argv.slice(2);
  const suiteIndex = args.indexOf('--suite');
  const suite = suiteIndex < 0 ? 'smoke' : args[suiteIndex + 1];
  if (!['smoke', 'broad', 'fresh'].includes(suite)) throw Error('Use --suite smoke, broad, or fresh');
  const outputIndex = args.indexOf('--output');
  if (outputIndex >= 0 && !args[outputIndex + 1]) throw Error('--output requires a path');
  const cases = suite === 'fresh' ? freshCases() : suite === 'broad' ? broaderCases() : smokeCases();
  if (!args.includes('--live')) {
    console.log(`No API calls made. Suite ${suite}: ${cases.length} synthetic cases. Add --live to evaluate.`);
    return;
  }
  const path = require('path'), fs = require('fs');
  require('dotenv').config({ path: path.join(__dirname, '.env') });
  const observer = createSemanticShadow({ client: require('./openai_service'),
    env: { SEMANTIC_ROUTING_MODE: 'shadow', SEMANTIC_SHADOW_TIMEOUT_MS: '10000', SEMANTIC_SHADOW_MAX_CALLS: String(cases.length) } });
  const report = { syntheticOnly: true, observationOnly: true, suite, testedAt: new Date().toISOString(),
    model: 'gpt-4o', oneSamplePerCase: true,
    ...await evaluateCases(cases, observer, row => console.error(`${row.id}: ${row.matched ? 'PASS' : 'FAIL'} (${row.result.status})`)) };
  if (outputIndex >= 0) {
    fs.writeFileSync(path.resolve(args[outputIndex + 1]), JSON.stringify(report, null, 2));
  }
  console.log(JSON.stringify(report.summary, null, 2));
}

if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { scoreCase, summarize, evaluateCases };
