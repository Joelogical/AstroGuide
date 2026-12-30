/**
 * Profile routing record for the active chart subject.
 * Built from routeChatIntent. Not model prose.
 * chartKey binds the record to the birth chart in the request.
 * coverage tracks assigned dimensions. recentCoverage keeps up to 12 prior
 * subjects for this chart, without storing conversation text.
 * Keep chartKeyFromChart in sync with the copy in frontend/index.html.
 */

const { cleanTakeaways } = require("./reading_continuity");
const { parseClickedAspect } = require("./chart_architecture");
const { routeChatIntent } = require("./intent_router");
const { sanitizeCoverage, subjectKeyFromState } = require("./interpretive_depth");
const { isBroadPersonalRequest } = require("./personal_request");
const { sanitizeExploration } = require("./chart_exploration");

const SUPPORTED_INTENTS = {
  ASPECT: true,
  PLACEMENT: true,
  CHART_ANALYSIS: true,
  PERSONAL_SYNTHESIS: true,
};

function identityPart(value) {
  if (value == null) return "";
  const text = String(value).trim();
  if (!text) return "";
  const number = Number(text);
  if (Number.isFinite(number)) return String(number);
  return text;
}

function chartKeyFromChart(chart) {
  if (!chart || typeof chart !== "object") return "";
  const birth =
    chart.birthData && typeof chart.birthData === "object" ? chart.birthData : {};
  const location =
    birth.location && typeof birth.location === "object" ? birth.location : {};
  const system =
    String(chart.chartSystem || "modern").toLowerCase() === "traditional"
      ? "traditional"
      : "modern";
  const unknown =
    chart.unknownBirthTime || birth.unknownBirthTime ? "unknown-time" : "known-time";
  return [
    chart.houseSystem === "equal" ? system + ":equal" : system,
    unknown,
    identityPart(birth.date),
    identityPart(birth.time),
    identityPart(location.latitude),
    identityPart(location.longitude),
    identityPart(location.timezone),
  ].join("|");
}

function aspectRecord(clicked) {
  if (!clicked) return null;
  return {
    planet1: clicked.planet1,
    aspect: clicked.aspect,
    planet2: clicked.planet2,
  };
}

function sameAspect(left, right) {
  if (!left || !right) return false;
  return (
    left.planet1 === right.planet1 &&
    left.aspect === right.aspect &&
    left.planet2 === right.planet2
  );
}

const MAX_RECENT = 12;
function recentCoverage(raw, state, chart) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set([subjectKeyFromState(state)]);
  const result = [];
  for (const record of raw.slice(0, MAX_RECENT + 1)) {
    const key = record?.subjectKey;
    if (typeof key !== "string" || key.length > 80 || seen.has(key)) continue;
    const value = key.slice(key.indexOf(":") + 1);
    const subject = record.kind === "house" ? "house " + value : value.replace(/[-|]/g, " ");
    const target = record.kind === "aspect"
      ? { intent: "ASPECT", aspect: parseClickedAspect(subject) }
      : { intent: "PLACEMENT", subject };
    const checked = sanitizeCoverage(record, target, chart);
    if (!checked?.covered.length) continue;
    result.push(checked);
    seen.add(key);
    if (result.length === MAX_RECENT) break;
  }
  return result;
}

function withCoverage(state, raw, chart) {
  if (state.aspect && Array.isArray(raw.linkedAspects)) {
    state.linkedAspects = raw.linkedAspects.slice(0, 5).filter(id =>
      typeof id === "string" && id.length <= 80 && /^[a-z]+\/[a-z]+\/[a-z]+$/.test(id));
  }
  const summaries = cleanTakeaways(raw?.takeaways);
  if (summaries.length) state.takeaways = summaries;
  const recent = recentCoverage(raw?.recentCoverage, state, chart);
  if (recent.length) state.recentCoverage = recent;
  const exploration = sanitizeExploration(raw && raw.exploration, chart);
  if (exploration) state = { ...state, exploration };
  if (!raw || raw.coverage == null) return state;
  const coverage = sanitizeCoverage(raw.coverage, state, chart);
  if (!coverage) return state;
  return { ...state, coverage };
}

function validateConversationState(raw, chart) {
  if (raw == null) return null;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const chartKey = chartKeyFromChart(chart);
  if (!chartKey || raw.chartKey !== chartKey) return null;
  const subject = typeof raw.subject === "string" ? raw.subject.trim() : "";
  if (!subject || subject.length > 500) return null;
  if (!SUPPORTED_INTENTS[raw.intent]) return null;
  if (raw.intent === "PERSONAL_SYNTHESIS" && !isBroadPersonalRequest(subject)) return null;
  const routed = routeChatIntent({ message: subject, history: [] });
  if (!routed || routed.primaryIntent !== raw.intent) return null;
  if (raw.intent === "ASPECT") {
    const parsed = aspectRecord(parseClickedAspect(subject));
    if (!parsed || !sameAspect(raw.aspect, parsed)) return null;
    return withCoverage(
      {
        subject: subject,
        intent: "ASPECT",
        aspect: parsed,
        chartKey: chartKey,
      },
      raw,
      chart,
    );
  }
  if (raw.aspect != null) return null;
  return withCoverage(
    {
      subject: subject,
      intent: raw.intent,
      aspect: null,
      chartKey: chartKey,
    },
    raw,
    chart,
  );
}

function conversationStateFromRoute(route, chart) {
  if (!route || !SUPPORTED_INTENTS[route.primaryIntent]) return null;
  const subject = String(route.questionForMode || "").trim();
  if (!subject || subject.length > 500) return null;
  if (route.primaryIntent === "PERSONAL_SYNTHESIS" && !isBroadPersonalRequest(subject)) return null;
  const chartKey = chartKeyFromChart(chart);
  if (!chartKey) return null;
  const checked = routeChatIntent({ message: subject, history: [] });
  if (!checked || checked.primaryIntent !== route.primaryIntent) return null;
  if (route.primaryIntent === "ASPECT") {
    const aspect = aspectRecord(checked.clickedAspect);
    if (!aspect) return null;
    return {
      subject: subject,
      intent: "ASPECT",
      aspect: aspect,
      chartKey: chartKey,
    };
  }
  return {
    subject: subject,
    intent: route.primaryIntent,
    aspect: null,
    chartKey: chartKey,
  };
}

function cloneCoverage(coverage) {
  return {
    subjectKey: coverage.subjectKey,
    kind: coverage.kind,
    covered: coverage.covered.slice(),
  };
}

function coverageToStore(base, previous, depth) {
  const key = subjectKeyFromState(base);
  if (!key) return null;
  if (
    depth &&
    depth.applicable &&
    depth.coverage &&
    depth.coverage.subjectKey === key &&
    Array.isArray(depth.coverage.covered)
  ) {
    return cloneCoverage(depth.coverage);
  }
  if (depth && depth.applicable === false) return null;
  if (!previous || !previous.coverage || previous.coverage.subjectKey !== key) {
    return null;
  }
  if (!Array.isArray(previous.coverage.covered)) return null;
  return cloneCoverage(previous.coverage);
}

function nextConversationState(route, chart, previous, depth, exploration, thread) {
  const base = conversationStateFromRoute(route, chart);
  if (!base) return previous || null;
  const ledger = sanitizeExploration(exploration && exploration.exploration || previous && previous.exploration, chart);
  if (ledger) base.exploration = ledger;
  const coverage = coverageToStore(base, previous, depth);
  if (coverage) base.coverage = coverage;
  if (base.aspect && thread?.linkedAspects) base.linkedAspects = thread.linkedAspects;
  else if (route.inheritedIntent && sameAspect(base.aspect, previous?.aspect) && previous.linkedAspects) {
    base.linkedAspects = previous.linkedAspects;
  }
  if (previous?.chartKey === base.chartKey) {
    if (previous.takeaways?.length) base.takeaways = previous.takeaways;
    const recent = [previous.coverage, ...(previous.recentCoverage || [])]
      .filter(item => item?.covered.length && item.subjectKey !== subjectKeyFromState(base))
      .slice(0, MAX_RECENT);
    if (recent.length) base.recentCoverage = recent;
  }
  return base;
}

module.exports = {
  chartKeyFromChart,
  validateConversationState,
  conversationStateFromRoute,
  nextConversationState,
};
