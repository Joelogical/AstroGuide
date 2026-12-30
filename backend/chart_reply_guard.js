/** Catch model requests to re-collect birth data the chat request already has. */
function requestsBirthDetails(reply) {
  const text = String(reply || "").toLowerCase().replace(/[’‘]/g, "'");
  return /\b(?:i(?:'d| would)? (?:need|require)|i need|please (?:provide|share|give)|(?:could|can) you (?:provide|share|give)|(?:what|when|where) (?:is|was|were|are))\b[^.!?]{0,160}\b(?:birth (?:details|data|date|time|place|location)|date of birth|born)\b/.test(text);
}
// Check explicit positive pair claims against the supplied natal aspect list.
function unsupportedPair(reply, chart, angleAspects = []) {
  if (!Array.isArray(chart?.aspects) || !chart.aspects.length) return false;
  const canonical = s => String(s).toLowerCase().replace(/^asc$/, "ascendant").replace(/^mc$/, "midheaven")
    .replace(/^(opposite|opposes)$/, "opposition").replace(/^conjunct$/, "conjunction").replace(/^(square|trine|sextile)s$/, "$1");
  const key = (a, relation, b) => [canonical(a),canonical(b)].sort().join("/") + "/" + canonical(relation);
  const known = new Set(chart.aspects.filter(a => a?.planet1 && a.planet2 && a.aspect)
    .map(a => key(a.planet1,a.aspect,a.planet2)));
  if (!known.size) return false;
  for (const a of angleAspects || []) known.add(key(a.planet, a.aspect, a.angle));
  const body = "(sun|moon|mercury|venus|mars|jupiter|saturn|uranus|neptune|pluto|ascendant|midheaven|asc|mc)";
  const pair = new RegExp("\\b" + body + "(?:['’]s)?\\s+(?:is )?(opposition|opposite|opposes|squares?|trines?|sextiles?|conjunct|conjunction)\\s+(?:(?:to|with) )?(?:(?:the|your) )?" + body + "\\b","gi");
  return [...String(reply).matchAll(pair)].some(([,a,r,b]) => !known.has(key(a,r,b)));
}
module.exports = { requestsBirthDetails, unsupportedPair };
