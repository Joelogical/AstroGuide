/** Decide whether to leave natal interpretation for a general explanation. */
function isGeneralAstrologyQuestion(input) {
  const text = String((input && input.message) || "").toLowerCase().trim();
  const question = /\b(what does|tell me about|explain|what is|what are|describe|what about|how about)\b/.test(text);
  const concept = /\b(venus|sun|moon|mercury|mars|jupiter|saturn|uranus|neptune|pluto|scorpio|aries|taurus|gemini|cancer|leo|virgo|libra|sagittarius|capricorn|aquarius|pisces)\b/.test(text);
  if (!question || !concept) return false;
  // Explicit educational scope wins even during an active chart discussion.
  if (/\b(in astrology|in general|generally|as a concept|not (?:about )?my chart)\b/.test(text)) return true;
  if (/\bmy\b|\bi(?:'m|’m| am| work| have| want| plan| study| feel| need| hope)\b|\b(?:in (?:that|this) context|for me|what would that look like)\b/.test(text)) return false;
  // A bare subject transition during a validated natal conversation is a
  // new natal subject. Keep standalone / planet-sign educational questions
  // general; do not infer natal context merely because a chart is loaded.
  const state = input && input.validatedState;
  const hasSubject = state && ["PLACEMENT", "ASPECT", "CHART_ANALYSIS"].includes(state.intent) && state.subject;
  const bareTransition = /^(?:(?:now|next|instead)[,\s]+)?(?:tell me (?:more )?about|what about|how about|explain|describe)\s+(?:(?:the|planet)\s+)?(?:sun|moon|mercury|venus|mars|jupiter|saturn|uranus|neptune|pluto)[.!?]*$/.test(text);
  if (hasSubject && bareTransition) return false;
  return true;
}

module.exports = { isGeneralAstrologyQuestion };
