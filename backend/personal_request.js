/** Explicit broad personal requests; specific planets/life topics stay elsewhere. */
function isBroadPersonalRequest(message) {
  const text = String(message || "").toLowerCase().replace(/[?!.,]+/g, "").trim()
    .replace(/^(?:please |(?:can|could|would) you )/, "");
  return /^(?:tell me (?:more )?about (?:myself|me)|tell me more about who i am|who am i|what am i like|describe (?:me|my personality)|what (?:else )?can you tell me about (?:myself|me))$/.test(text);
}
function isUnscopedReadingContinuation(message) {
  const text = String(message || "").toLowerCase().trim().replace(/[\\.!?]+$/g, "").trim();
  return /^(?:tell me more|say more|go deeper|keep going|what else)$/.test(text);
}
module.exports = { isBroadPersonalRequest, isUnscopedReadingContinuation };
