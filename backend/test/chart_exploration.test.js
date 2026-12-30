const assert = require("assert");
const { ensureArchitecture } = require("../chart_architecture");
const { routeChatIntent } = require("../intent_router");
const { conversationStateFromRoute, nextConversationState, validateConversationState } = require("../conversation_state");
const { explorationCatalog, selectChartExploration, confirmChartExploration, conclusionThemes } = require("../chart_exploration");
const { composeSystemContent } = require("../prompt_layers");
const { requestsBirthDetails } = require("../chart_reply_guard");
const { timedChart, unknownTimeChart, traditionalChart } = require("./fixtures");

module.exports = function () {
  assert.equal(requestsBirthDetails("To provide a deeper interpretation, I'd need to know your birth details, such as your date, time, and place of birth."), true);
  assert.equal(requestsBirthDetails("Could you share your date of birth?"), true);
  assert.equal(requestsBirthDetails("Your birth time is unknown, so houses cannot be interpreted."), false);
  assert.equal(requestsBirthDetails("Saturn is in Taurus in your loaded chart."), false);
  for (const message of ["Tell me more", "tell me more\\"]) {
    const orphan = routeChatIntent({ message, history: [], chartAvailable: true });
    assert.equal(orphan.loadedChartFallback, true);
    assert.equal(orphan.questionForMode, "Tell me about myself");
    assert.ok(selectChartExploration({ route: orphan, architecture: ensureArchitecture(timedChart()) }));
    assert.equal(routeChatIntent({ message, history: [] }).loadedChartFallback, false);
  }
  const smallTalk = routeChatIntent({ message: "Tell me more", chartAvailable: true,
    history: [{ role: "user", content: "Tell me about cooking" }] });
  assert.equal(smallTalk.loadedChartFallback, false);
  const chart = timedChart();
  chart.aspects.push({ planet1: "venus", planet2: "jupiter", aspect: "semisquare", orb: 0.6 });
  const arch = ensureArchitecture(chart);
  const reproChart = timedChart();
  reproChart.aspects.push({ planet1: "venus", planet2: "saturn", aspect: "opposition", orb: 0.8 });
  const reproArch = ensureArchitecture(reproChart);
  const reproItem = explorationCatalog(reproArch).find(i => i.id === "aspect:saturn:venus:opposition");
  const reproReply = "With Venus opposing Saturn by only 0.8 degrees and separating, this introduces a layer of caution and responsibility in relationships. You might experience hesitance when expressing affection or seeking connection.";
  const reproPlan = { phase: "explore", presented: [reproItem.id], alreadyCovered: [] };
  const reproConfirmed = confirmChartExploration(reproPlan, reproReply, reproArch);
  assert.deepEqual(reproConfirmed.exploration.covered, [reproItem.id], "opposing must count as an interpreted opposition");
  const reproRoute = routeChatIntent({ message: "Tell me about myself" });
  const afterRepro = selectChartExploration({ route: reproRoute, architecture: reproArch,
    previous: { exploration: reproConfirmed.exploration }, history: [] });
  assert.equal(afterRepro.presented.includes(reproItem.id), false, "the next continuation must not reassign Venus-Saturn");
  assert.equal(afterRepro.presented[0].startsWith("aspect:"), false, "a broad continuation should rotate away from the aspect queue when other high-value evidence exists");
  const repetitiveMeaning = "This aspect balances your desire for stability and structure with a need for freedom and innovation. It supports disciplined action, patience, and long-term goals in relationships.";
  assert.ok(conclusionThemes(repetitiveMeaning).includes("stability_change"));
  assert.ok(conclusionThemes(repetitiveMeaning).includes("disciplined_achievement"));
  assert.deepEqual(conclusionThemes("The third house ruler is Mercury in Gemini. You may process ideas through conversation and comparison."), []);
  const meaningConfirmed = confirmChartExploration(reproPlan, reproReply + "\n\n" + repetitiveMeaning, reproArch);
  const meaningState = nextConversationState(reproRoute, reproChart, null, null, meaningConfirmed);
  const meaningRetained = validateConversationState(JSON.parse(JSON.stringify(meaningState)), reproChart);
  const afterMeaning = selectChartExploration({ route: reproRoute, architecture: reproArch, previous: meaningRetained, history: [] });
  assert.ok(afterMeaning.themes.includes("stability_change"), "conclusions survive outside recent history");
  assert.ok(afterMeaning.directive.includes("CONCLUSIONS ALREADY EXPLAINED"));
  assert.ok(afterMeaning.directive.includes("Do not add a final paragraph that ties it back"));
  assert.ok(afterMeaning.insights.some(s => s.includes("caution and responsibility")), "actual previous implications persist beyond recent history");
  const migrated = selectChartExploration({ route: reproRoute, architecture: reproArch,
    history: [{ role: "assistant", content: reproReply }] });
  assert.ok(migrated.alreadyCovered.includes(reproItem.id), "existing prose must migrate into coverage");
  for (const [aspect, wording] of [["conjunction", "conjunct"], ["square", "squares"], ["trine", "trines"], ["sextile", "sextiles"], ["quincunx", "inconjunct"]]) {
    const paraphraseArch = { ...reproArch, aspectsAnnotated: [{ planet1: "venus", planet2: "saturn", aspect, orb: 0.8 }] };
    const item = explorationCatalog(paraphraseArch).find(i => i.id === "aspect:saturn:venus:" + aspect);
    const text = "Venus " + wording + " Saturn in this chart. This connection can describe a different way of approaching affection, commitment, and the boundaries you maintain with other people.";
    assert.deepEqual(confirmChartExploration({ ...reproPlan, presented: [item.id] }, text, paraphraseArch).exploration.covered, [item.id]);
  }
  const catalog = explorationCatalog(arch);
  assert.ok(catalog.some(i => i.id.endsWith(":semisquare")));
  const cycleArch = { ...arch, dispositors: { chains: {
    mars: { type:"cycle", chain:["mars","saturn","venus","jupiter","mars"] },
    saturn: { type:"cycle", chain:["saturn","venus","jupiter","mars","saturn"] },
    sun: { type:"cycle", chain:["sun","saturn","venus","jupiter","mars","saturn"] },
  } } };
  const cycles = explorationCatalog(cycleArch).filter(i => i.id.startsWith("dispositor-cycle:"));
  assert.equal(cycles.length,1,"rotations and entry paths must not become separate discoveries of the same cycle");
  const cycleReply="Mars is part of a cycle involving Saturn, Venus, and Jupiter. This loop links your actions with the values, responsibilities, and broader aims you consider when making decisions.";
  const cycleCoverage=confirmChartExploration({phase:"explore",presented:[cycles[0].id],alreadyCovered:[]},cycleReply,cycleArch);
  assert.deepEqual(cycleCoverage.exploration.covered,[cycles[0].id],"plain cycle wording must count as covered rulership evidence");
  assert.equal(selectChartExploration({route:reproRoute,architecture:cycleArch,previous:{exploration:cycleCoverage.exploration}}).presented.includes(cycles[0].id),false);
  const broadlyStarted = { exploration: { covered: ["aspect:moon:sun:opposition", "placement:saturn", "house-ruler:1"],
    lastFocus: ["aspect:moon:sun:opposition", "placement:saturn", "house-ruler:1"], insights: [repetitiveMeaning] } };
  const broader = selectChartExploration({ route: reproRoute, architecture: arch, previous: broadlyStarted });
  assert.ok(/^(dispositor:|aspect:.*:semisquare$)/.test(broader.presented[0]), "open less-explored rulership or minor-aspect families before another major-aspect tour");
  assert.ok(broader.directive.includes(repetitiveMeaning), "generation receives the actual previous meaning, not just labels");
  const careerArch = { ...arch,planetConditions:{...arch.planetConditions,sun:{...arch.planetConditions.sun,house:10}},
    houseChains:[{house:10,sign:"Capricorn",ruler:"saturn",rulerSign:"Capricorn",rulerHouse:1},
      {house:4,sign:"Cancer",ruler:"moon",rulerSign:"Cancer",rulerHouse:7}] };
  const afterCareer=selectChartExploration({route:reproRoute,architecture:careerArch,
    previous:{exploration:{covered:["placement:sun"],lastFocus:["placement:sun"]}}});
  const picked=explorationCatalog(careerArch).find(item=>item.id===afterCareer.presented[0]);
  assert.equal(picked.domains.includes("house:10"),false,"a new technique must not immediately reopen the same career domain when supported alternatives exist");
  let state = null, history = [], selected = [];
  for (let turn = 0; turn < 20; turn++) {
    const message = turn === 0 ? "Tell me about myself" : turn % 2 ? "Tell me more about myself" : "Tell me more";
    const route = routeChatIntent({ message, history, validatedState: state });
    assert.equal(route.primaryIntent, "PERSONAL_SYNTHESIS");
    const plan = selectChartExploration({ route, architecture: arch, previous: state, history });
    assert.ok(plan);
    if (turn > 0 && plan.phase !== "exhausted") assert.equal(plan.presented.length, 1);
    for (const id of plan.presented) assert.equal(selected.includes(id), false, "reselected " + id);
    selected.push(...plan.presented);
    // Developed synthetic replies quote the assigned facts and explain them.
    const reply = catalog.filter(i => plan.presented.includes(i.id)).map(i => i.evidence +
      ". This can describe a distinct tendency in how you respond to experience, adding a different perspective to what we have already explored together.").join("\n\n");
    const confirmed = confirmChartExploration(plan, reply, arch);
    state = nextConversationState(route, chart, state, null, confirmed);
    state = validateConversationState(JSON.parse(JSON.stringify(state)), chart);
    assert.ok(state);
    history = [...history, { role: "user", content: message }, { role: "assistant", content: reply }].slice(-10);
  }
  assert.equal(state.exploration.covered.length, catalog.length);
  assert.ok(selected.some(id => id.endsWith(":semisquare")));
  assert.equal(history.some(h => h.content === "Tell me about myself"), false);
  const exhaustedRoute = routeChatIntent({ message: "Tell me more", history, validatedState: state });
  assert.equal(selectChartExploration({ route: exhaustedRoute, architecture: arch, previous: state }).phase, "exhausted");
  const repaired = selectChartExploration({ route: exhaustedRoute, architecture: arch, previous: state, repair: true });
  assert.deepEqual(repaired.presented, []);
  assert.deepEqual(repaired.exploration.covered, state.exploration.covered);
  const freshRoute = routeChatIntent({ message: "Tell me about myself" });
  const fresh = selectChartExploration({ route: freshRoute, architecture: arch });
  assert.equal(confirmChartExploration(fresh, "Here is a generic repeated portrait.", arch).exploration.covered.length, 0);
  const prompt = composeSystemContent({ thesisMode: true, question: "Tell me more about myself", preferredMode: "beginner", chartExploration: fresh, chartFactsOnly:"Jupiter in Sagittarius — supplied computed fact." });
  assert.ok(prompt.includes("CUMULATIVE CHART EXPLORATION"));
  assert.ok(prompt.includes("INTERNAL QUESTION FOR THIS OBSERVATION"));
  assert.ok(prompt.includes("never invent a personal event"));
  assert.ok(prompt.includes("Jupiter in Sagittarius — supplied computed fact."),"broad personal replies must receive the computed placements, including facts omitted from a selected chain");
  assert.equal(prompt.includes("go further into the same pattern"), false);
  const other = { ...chart, birthData: { date: "2000-01-01" } };
  assert.equal(validateConversationState(state, other), null);
  const typed = routeChatIntent({ message: "Tell me about Venus", validatedState: state });
  assert.equal(selectChartExploration({ route: typed, architecture: arch, previous: state }), null);
  const switched = nextConversationState(typed, chart, state);
  assert.deepEqual(switched.exploration, state.exploration);
  const factual = routeChatIntent({ message: "What degree is Venus?", validatedState: state });
  assert.equal(selectChartExploration({ route: factual, architecture: arch }), null);
  for (const source of [unknownTimeChart(), traditionalChart()]) {
    const constrained = explorationCatalog(ensureArchitecture(source));
    if (source.unknownBirthTime) assert.equal(constrained.some(i => /house-ruler/.test(i.id) || /house /.test(i.evidence)), false);
    if (source.chartSystem === "traditional") assert.equal(constrained.some(i => /uranus|neptune|pluto/.test(i.evidence)), false);
  }
  const tampered = { ...state, exploration: { version: 1, covered: ["invented", catalog[0].id] } };
  assert.deepEqual(validateConversationState(tampered, chart).exploration.covered, [catalog[0].id]);
  assert.ok(conversationStateFromRoute(freshRoute, chart));
  // Repairs bind to the last confirmed focus, not whichever older chart
  // factor is most prominent in the architecture or retained history.
  const repairPlan = selectChartExploration({ route: freshRoute, architecture: arch,
    previous: { exploration: { covered: [catalog[0].id], lastFocus: [catalog[0].id] } }, repair: true });
  assert.ok(repairPlan.directive.includes("PREVIOUS FOCUS: " + catalog[0].evidence));
  assert.ok(repairPlan.directive.includes("CLARIFICATION, NOT EXPLORATION"));
  assert.equal(repairPlan.directive.includes("Begin with a new observation"), false);
  assert.equal(repairPlan.directive.includes("Mention old factors only to explain a genuinely new connection"), false);
  assert.ok(fresh.directive.includes("Begin with a new observation"));
  const repairConfirmed = confirmChartExploration(repairPlan, "A simpler explanation.", arch);
  assert.deepEqual(repairConfirmed.exploration.lastFocus, [catalog[0].id]);
  const supporting = explorationCatalog(arch).find(i => i.id === "placement:saturn");
  const supportingReply = supporting.evidence + ". This placement adds an important dimension to the earlier interpretation, particularly in how the person approaches responsibilities and their public identity.";
  const withSupport = confirmChartExploration({ phase:"explore",presented:[catalog[0].id],alreadyCovered:[] },supportingReply,arch);
  assert.ok(withSupport.exploration.covered.includes("placement:saturn"),"supporting evidence must be recorded immediately when developed");
  const repairWithLegacyHistory = selectChartExploration({ route:freshRoute,architecture:arch,previous:{exploration:{covered:[],lastFocus:[]}},
    history:[{role:"assistant",content:supportingReply}],repair:true });
  assert.deepEqual(repairWithLegacyHistory.alreadyCovered,[],"a repair cannot silently migrate old coverage");
  assert.deepEqual(confirmChartExploration(repairWithLegacyHistory,supportingReply,arch).exploration.covered,[],"a repair cannot consume a new factor");
};
