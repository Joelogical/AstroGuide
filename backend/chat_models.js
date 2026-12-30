const { isBroadPersonalRequest } = require("./personal_request");

const EVERYDAY = "gpt-5.4-mini";
const INTERPRETATION = "gpt-5.4";

function selectChatModel(route, hasChart) {
  const message = route.asked || "";
  if (!hasChart || route.factual) return EVERYDAY;
  if (/\b(?:briefly|quick answer|one sentence|short version|simplify|rephrase|in simpler terms)\b/i.test(message)) return EVERYDAY;
  const subject = route.questionForMode || message;
  if (route.aspectMode || route.chartMode || route.chartAnalysisMode ||
      isBroadPersonalRequest(subject) ||
      /\b(?:my (?:birth |natal )?chart|my placements|these aspects|chart reading|chart interpretation|birth chart|natal chart|go deeper|deep dive|in[- ]depth|detailed reading)\b/i.test(subject + " " + message)) {
    return INTERPRETATION;
  }
  return EVERYDAY;
}

// Match the live comparison settings across drafts, edits and tool continuations.
function completionSettings(model, maxTokens) {
  return { model, max_completion_tokens: maxTokens, reasoning_effort: "none" };
}

module.exports = { EVERYDAY, INTERPRETATION, selectChatModel, completionSettings };
