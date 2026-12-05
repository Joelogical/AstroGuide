/** Catch model requests to re-collect birth data the chat request already has. */
function requestsBirthDetails(reply) {
  const text = String(reply || "").toLowerCase().replace(/[’‘]/g, "'");
  return /\b(?:i(?:'d| would)? (?:need|require)|i need|please (?:provide|share|give)|(?:could|can) you (?:provide|share|give)|(?:what|when|where) (?:is|was|were|are))\b[^.!?]{0,160}\b(?:birth (?:details|data|date|time|place|location)|date of birth|born)\b/.test(text);
}
module.exports = { requestsBirthDetails };
