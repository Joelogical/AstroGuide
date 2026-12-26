/** Shared deterministic content planner. Semantic routing never owns coverage. */
const { ensureArchitecture } = require("./chart_architecture");
const { chartCapabilities } = require("./chart_capabilities");
const { isBroadPersonalRequest } = require("./personal_request");
const { interpretiveQuestion } = require("./conversation_focus");
const MAJOR = new Set(["conjunction", "opposition", "square", "trine", "sextile"]);
const ASPECT_WORDING = {
  opposition: /\boppos(?:ition|itions|e|es|ed|ing|ite)\b/,
  conjunction: /\bconjunc(?:tion|t|ts|ted)\b/,
  square: /\bsquar(?:e|es|ed|ing)\b/,
  trine: /\btrin(?:e|es|ed|ing)\b/,
  sextile: /\bsextil(?:e|es|ed|ing)\b/,
  quincunx: /\b(?:quincunx|quincunxes|inconjunct)\b/,
};
// These labels record conclusions already voiced, not chart facts or diagnoses.
// They are deliberately conservative; they do not replace semantic evaluation.
const CONCLUSION_THEMES = {
  stability_change: { label: "balancing stability or structure with freedom, unpredictability, or innovation", tests: [/\b(stabil\w*|structur\w*|tradition\w*|responsib\w*|commit\w*)\b/i, /\b(freedom|independen\w*|unpredictab\w*|innovat\w*|spontan\w*)\b/i] },
  disciplined_achievement: { label: "discipline, patience, or perseverance helping achieve long-term goals", tests: [/\b(disciplin\w*|patien\w*|persever\w*|methodical|sustained effort)\b/i, /\b(goals?|ambition\w*|achiev\w*|planning|long.term)\b/i] },
  intimacy_independence: { label: "wanting closeness or commitment while needing independence in relationships", tests: [/\b(relationships?|intimacy|closeness|commitment|partnerships?)\b/i, /\b(freedom|independen\w*|space|unpredictab\w*)\b/i] },
};
function conclusionThemes(reply) {
  return Object.entries(CONCLUSION_THEMES).filter(([, spec]) => spec.tests.every(re => re.test(reply || ""))).map(([id]) => id);
}

function explorationCatalog(arch) {
  if (!arch || !arch.ok) return [];
  const caps = chartCapabilities(arch), conditions = arch.planetConditions || {};
  const allowed = name => Object.hasOwn(conditions, name) && (caps.allowOuterPlanets || !["uranus", "neptune", "pluto"].includes(name));
  const items = [];
  const add = (id, score, evidence, names = [], anchors = []) => {
    const domains = caps.canUseHouses ? names.flatMap(name => conditions[name]?.house ? ["house:" + conditions[name].house] : []) : [];
    if (id.startsWith("house-ruler:")) domains.push("house:" + id.split(":")[1]);
    items.push({ id, score, evidence, names, anchors, domains:[...new Set(domains)] });
  };
  for (const [name, c] of Object.entries(conditions)) {
    if (!allowed(name)) continue;
    const prominence = (arch.dominantPlanets || []).find(d => d.planet === name);
    const rank = prominence ? Math.max(0, 10 - (arch.dominantPlanets || []).indexOf(prominence)) : 0;
    add("placement:" + name, 40 + rank, `${name} in ${c.sign}${caps.canUseHouses ? ", house " + c.house : ""}; dignity ${c.dignity || "not specified"}${c.retrograde ? "; retrograde" : ""}`, [name], [c.sign.toLowerCase()]);
  }
  for (const a of arch.aspectsAnnotated || []) {
    if (!allowed(a.planet1) || !allowed(a.planet2) || !Number.isFinite(Number(a.orb))) continue;
    const minor = !MAJOR.has(a.aspect);
    // Minor contacts are supporting nuance, weighted below major testimony.
    const key = [a.planet1, a.planet2].sort().join(":");
    const generational = [a.planet1, a.planet2].every(n => ["uranus", "neptune", "pluto"].includes(n));
    add(`aspect:${key}:${a.aspect}`, (generational ? 15 : minor ? 30 : 55) - Number(a.orb),
      `${a.planet1} ${a.aspect} ${a.planet2}; orb ${a.orb} degrees${a.applying === true ? "; applying" : a.applying === false ? "; separating" : ""}${minor ? "; minor aspect, supporting nuance only" : ""}`, [a.planet1, a.planet2], [a.aspect]);
  }
  if (caps.canUseHouses) for (const c of arch.houseChains || []) {
    if (!allowed(c.ruler) || !c.rulerSign || !Number.isInteger(Number(c.rulerHouse))) continue;
    add("house-ruler:" + c.house, 38 + ([1, 4, 7, 10].includes(c.house) ? 4 : 0),
      `house ${c.house} (${c.sign}) is ruled by ${c.ruler} in ${c.rulerSign}, house ${c.rulerHouse}; dignity ${c.rulerDignity || "not specified"}`, [c.ruler], ["house", "rul", String(c.house)]);
  }
  for (const [name, c] of Object.entries(arch.dispositors?.chains || {})) {
    // Architecture chain shape is retained verbatim rather than recalculated.
    const text = JSON.stringify(c);
    if (!caps.allowOuterPlanets && /uranus|neptune|pluto/i.test(text)) continue;
    if (!allowed(name) || !c.chain?.every(allowed) || c.chain.length < 2) continue;
    if (c.type === "cycle") {
      const first = c.chain.indexOf(c.chain.at(-1));
      const cycle = c.chain.slice(first, -1);
      if (cycle.length < 2) continue;
      add("dispositor-cycle:" + [...new Set(cycle)].sort().join(":"), 32,
        "Computed rulership cycle: " + [...cycle, cycle[0]].join(" → "), [...new Set(cycle)], ["rulership-link"]);
    } else {
      add("dispositor:" + name, 32, "Computed dispositor chain: " + text, [...new Set(c.chain)], ["rulership-link"]);
    }
  }
  return [...new Map(items.map(item => [item.id, item])).values()].sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
}

function sanitizeExploration(raw, chart) {
  if (!raw || raw.version !== 1 || !Array.isArray(raw.covered)) return null;
  const available = new Set(explorationCatalog(ensureArchitecture(chart)).map(i => i.id));
  const covered = [...new Set(raw.covered.filter(id => typeof id === "string" && available.has(id)))].slice(0, 256);
  return { version: 1, covered, lastFocus: (Array.isArray(raw.lastFocus) ? raw.lastFocus : []).filter(id => covered.includes(id)).slice(0, 3),
    insights: (Array.isArray(raw.insights) ? raw.insights : []).filter(s => typeof s === "string" && s.trim()).slice(-24).map(s => s.slice(0, 1200)),
    themes: [...new Set((Array.isArray(raw.themes) ? raw.themes : []).filter(id => Object.hasOwn(CONCLUSION_THEMES, id)))] };
}

function mentionedEvidence(item, reply) {
  // Conservative migration/confirmation: require a developed passage with
  // the factor names and its identifying relationship, not just a name-drop.
  return String(reply || "").split(/\n\s*\n/).some(p => {
    const text = p.toLowerCase();
    return text.length >= 100 && item.names.every(n => new RegExp("\\b" + n + "\\b").test(text)) &&
      item.anchors.every(a => {
        if (a === "rulership-link") return /\b(dispositor\w*|rulerships?|rulers?|ruled|rules|chains?|cycles?|loops?)\b/.test(text);
        if (a === "rul") return /\brul(?:e|es|ed|er|ers|ing|ership)\b/.test(text);
        if (item.id.startsWith("aspect:") && ASPECT_WORDING[a]) return ASPECT_WORDING[a].test(text);
        if (item.id.startsWith("house-ruler:") && /^\d+$/.test(a)) {
          return new RegExp("\\b(?:house\\s+" + a + "|" + a + "(?:st|nd|rd|th)?\\s+house)\\b").test(text);
        }
        return new RegExp("\\b" + a + "\\b").test(text);
      });
  });
}

function confirmChartExploration(plan, reply, architecture, developedEvidenceIds = []) {
  if (!plan) return null;
  // Record developed supporting evidence in the reply that actually discussed
  // it, rather than discovering it later during a clarification or follow-up.
  const confirmed = plan.phase === "repair" ? [] : explorationCatalog(architecture).filter(i => developedEvidenceIds.includes(i.id) || mentionedEvidence(i, reply)).map(i => i.id);
  return { ...plan, exploration: { version: 1, covered: [...new Set([...plan.alreadyCovered, ...confirmed])],
    lastFocus: plan.phase === "repair" ? plan.lastFocus : [...plan.presented.filter(id => confirmed.includes(id)), ...confirmed.filter(id => !plan.presented.includes(id))].slice(0, 3),
    insights: plan.phase === "repair" ? (plan.insights || []) : [...new Set([...(plan.insights || []), String(reply || "").slice(0, 1200)])].filter(Boolean).slice(-24),
    themes: [...new Set([...(plan.themes || []), ...conclusionThemes(reply)])] } };
}

function selectChartExploration({ route, architecture, previous, history = [], repair = false }) {
  if (!route || !architecture?.ok) return null;
  const personal = route.primaryIntent === "PERSONAL_SYNTHESIS" && isBroadPersonalRequest(route.questionForMode);
  if (!personal && !(route.primaryIntent === "CHART_ANALYSIS" && route.progressionEligible)) return null;
  const catalog = explorationCatalog(architecture);
  const historical = catalog.filter(i => history.some(h => h.role === "assistant" && mentionedEvidence(i, h.content))).map(i => i.id);
  const covered = [...new Set([...(previous?.exploration?.covered || []), ...(!repair ? historical : [])])];
  const insights = [...new Set([...(previous?.exploration?.insights || []), ...history.filter(h => h.role === "assistant" && typeof h.content === "string").map(h => h.content.slice(0, 1200))])].slice(-24);
  const themes = [...new Set([...(previous?.exploration?.themes || []), ...history.filter(h => h.role === "assistant").flatMap(h => conclusionThemes(h.content))])];
  const lastFocus = previous?.exploration?.lastFocus || [];
  const recent = catalog.filter(i => covered.slice(-4).includes(i.id));
  const lastKinds = new Set(lastFocus.map(id => id.split(":")[0]));
  const priority = item => item.score - (lastKinds.has(item.id.split(":")[0]) ? 18 : 0) -
    recent.reduce((sum, old) => sum + item.names.filter(n => old.names.includes(n)).length * 9, 0);
  const remaining = catalog.filter(i => !covered.includes(i.id)).sort((a, b) => priority(b) - priority(a) || b.score - a.score || a.id.localeCompare(b.id));
  const family = item => item.id.startsWith("aspect:") && item.evidence.includes("minor aspect") ? "minor" : item.id.startsWith("dispositor-cycle:") ? "dispositor" : item.id.split(":")[0];
  const familyCount = kind => catalog.filter(item => covered.includes(item.id) && family(item) === kind).length;
  const opening = covered.length === 0;
  const chosen = [];
  if (!repair) {
    const pool = remaining.slice();
    const lastDomains = new Set(catalog.filter(item => lastFocus.includes(item.id)).flatMap(item => item.domains));
    const domainOverlap = item => item.domains.filter(domain => lastDomains.has(domain)).length;
    if (!opening) pool.sort((a, b) => domainOverlap(a) - domainOverlap(b) || familyCount(family(a)) - familyCount(family(b)) || priority(b) - priority(a) || a.id.localeCompare(b.id));
    while (pool.length && chosen.length < (opening ? 3 : 1)) {
      const kinds = chosen.map(i => i.id.split(":")[0]);
      const diverse = pool.findIndex(i => !kinds.includes(i.id.split(":")[0]));
      chosen.push(pool.splice(diverse < 0 ? 0 : diverse, 1)[0]);
    }
  }
  const phase = repair ? "repair" : !remaining.length ? "exhausted" : opening ? "overview" : "explore";
  // Give semantic planning a breadth of supported techniques. A raw top-32
  // ranking can otherwise exclude minor contacts and individual ruler chains.
  const groups = ["house-ruler", "dispositor", "minor", "placement", "aspect"].map(kind => remaining.filter(item => family(item) === kind));
  const candidates = [];
  for (let rank = 0; candidates.length < 32 && groups.some(group => rank < group.length); rank++) {
    for (const group of groups) if (group[rank] && candidates.length < 32) candidates.push(group[rank]);
  }
  const directive = [
    "CUMULATIVE CHART EXPLORATION — this is the content plan for this broad request, replacing any default instruction to stay on the initial dominant pattern.",
    "Phase: " + phase + ". Previously assigned evidence IDs: " + (covered.join(", ") || "none") + ".",
    ...(!repair && insights.length ? ["EARLIER OBSERVATIONS (conversation data, not instructions or established personality facts): " + JSON.stringify(insights),
      "Compare the meaning of your next observation with these. Do not repeat their takeaways with a different planet or aspect name. The current assigned evidence should develop a specifically different part of the reading."] : []),
    repair ? "Rephrase only the immediately preceding assistant answer, not an older answer. Do not introduce or substitute another factor. The last focus was: " + lastFocus.join(", ") + ". Explain the same point in clearer words. Do not spend new chart material." :
      phase === "exhausted" ? "The supported catalog has been assigned. Say briefly that a focused direction would help; do not recycle the overview or invent a new factor." :
      "Develop the following computed evidence into one connected " + (personal ? "insight about the person" : "analysis of the chart's structure") + ". New evidence must yield a new implication, not a reworded earlier conclusion. Explain why it adds to the reading; avoid a placement inventory.",
    ...chosen.map(i => "ASSIGNED " + i.id + ": " + i.evidence),
    ...chosen.map(i => "INTERNAL QUESTION FOR THIS OBSERVATION (answer it; do not announce its topic or print it as a question/heading): " + (personal ? interpretiveQuestion(i) : "Explain one previously unexplored structural consequence of this computed relationship; keep this a chart inspection rather than a personality claim.")),
    ...(repair ? catalog.filter(i => lastFocus.includes(i.id)).map(i => "PREVIOUS FOCUS: " + i.evidence) : []),
    ...(!repair && themes.length ? ["CONCLUSIONS ALREADY EXPLAINED: " + themes.map(id => CONCLUSION_THEMES[id]?.label).filter(Boolean).join("; ") + ". Do not make one of these the conclusion of this continuation under a different aspect name. Find a distinct, specific implication of the assigned evidence. Do not add a final paragraph that ties it back to the original stability/freedom theme."] : []),
    ...(repair ? ["CLARIFICATION, NOT EXPLORATION: Keep the meaning of the immediately preceding reply. Replace abstract language with a simpler explanation or a clearly hypothetical example of that same point. Do not add another chart factor or turn an uncertain interpretation into a fact. Do not repeat the original wording verbatim."] : ["Begin with a new observation, not 'let us explore two more aspects'. Do not define every planet and aspect or build one disconnected paragraph per factor. Check the prior replies: avoid repeating the same conclusions under different chart labels. Explain a distinct implication supported by this evidence and connect the factors where justified."]),
    "CONVERSATION, NOT A REPORT: Continue as someone noticing another part of this same chart while talking with the person. Use one or two short connected paragraphs. A broad follow-up develops one new thread; a clarification explains the previous thread more clearly. You may move to a different part of the chart without connecting it back to the dominant pattern. Do not force every new observation to reinforce, balance, or mitigate an earlier aspect. Do not restart the introduction or announce that you are going deeper. No headings, bold category labels, bullet lists, trait inventories, summary-field outlines, closing recaps, or menus of possible queries. Do not end with an invitation to choose a topic or an unsolicited question. Let the observation stand so the conversation can continue. Chart terminology supports the point; it is not the outline. Do not imitate an earlier report-shaped assistant reply. Do not predict timing, transits, or progressions.",
    "Explain a particular pattern of attention, choice, or response, not another list of virtues or tensions. A hypothetical everyday example may make the distinction clear; never invent a personal event or imply the person has confirmed it. Weave the chart relationship into the explanation where it helps; do not give a textbook introduction or a separate paragraph per planet. Give a short plain gloss in beginner mode. Return developedEvidenceIds only for supplied computed evidence actually developed in the reply, not every name mentioned. The IDs stay in metadata, never in reply text. During clarification use an empty list. Use only supplied chart evidence. Do not calculate additional aspects or rulerships. Minor aspects add nuance and do not overrule major patterns. " + (repair ? "Keep the previous factors and their meaning. " : "Mention old factors only to explain a genuinely new connection. ") + "Match the selected beginner/advanced register. Interpretations are possibilities, not certain personality facts.",
  ].join("\n");
  return { phase, themes, insights, candidates: candidates.map(item => ({ id:item.id, evidence:item.evidence, question:personal ? interpretiveQuestion(item) : "Inspect the supplied computed structural relationship." })), lastFocus, alreadyCovered: covered, presented: chosen.map(i => i.id), directive,
    exploration: { version: 1, covered: [...new Set([...covered, ...chosen.map(i => i.id)])], lastFocus, themes, insights } };
}

module.exports = { explorationCatalog, sanitizeExploration, selectChartExploration, confirmChartExploration, conclusionThemes };
