const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const personalMemory = require("../../frontend/personal_memory");

module.exports = async function () {
  const html = fs.readFileSync(path.join(__dirname, "../../frontend/index.html"), "utf8");
  const storage = { data: JSON.stringify([{id:"a", memoryMode:"remember", shareForReadings:false, name:"Sample", memory:{preferredMode:"advanced"}},
    {id:"b", memoryMode:"remember", shareForReadings:false, name:"Taylor", memory:{userGoals:["Study music"]}}]) };
  const read = () => JSON.parse(storage.data);
  let active = "a";
  function session() {
    const rows = [];
    const context = {
      getChartProfiles: read, setChartProfiles(profiles) { storage.data = JSON.stringify(profiles); },
      getActiveProfileId: () => active, profileById: id => read().find(p => p.id === id),
      personalMemory, conversationRenderEpoch: 1, messageInput: {}, resizeMessageInput() {},
      document: { createElement: () => ({style:{}}) }, ensureElementVisible() {},
      chatMessages: { appendChild: node => rows.push(node), querySelectorAll: () => [] },
      invalidateProfileWrites: () => assert.fail("Local request reached ordinary chat"),
      fetch: () => assert.fail("Memory should stay in the browser"),
    };
    vm.runInNewContext(html.slice(html.indexOf("let lastMemoryList"), html.indexOf("function migrateFromLegacyProfiles")) +
      html.slice(html.indexOf("async function handleSendMessage"), html.indexOf("function lastBotMessageEl")), context);
    return async text => {
      context.messageInput.value = text;
      await context.handleSendMessage();
      return rows.at(-1).textContent;
    };
  }
  let ask = session();
  assert.match(await ask("Remember that I am changing jobs."), /Sample/);
  assert.match(await ask("Remember that I am changing jobs."), /Already saved/);
  await ask("Remember that my partner plays piano.");
  ask = session();
  const found = await ask("What do you remember about my career?");
  assert.match(found, /changing jobs/);
  assert.doesNotMatch(found, /piano/);
  active = "b";
  assert.match(await ask("Forget memory 1"), /first/);
  assert.match(await ask("Show my memories"), /Study music/);
  assert.doesNotMatch(await ask("Show my memories"), /changing jobs/);
  active = "a";
  await ask("What did I tell you about my career?");
  assert.match(await ask("Update memory 1: I started my new job."), /updated/);
  assert.match(await ask("Show my memories"), /new job/);
  assert.match(await ask("Forget memory 1"), /removed/);
  assert.doesNotMatch(await session()("Show my memories"), /job/);
  assert.equal(read()[0].memory.preferredMode, "advanced");
  assert.deepEqual(read()[0].memory.notes, ["my partner plays piano."]);
  assert.match(html, /profileMemory: \{ preferredMode: profileForRequest\?\.memory\?\.preferredMode \|\| "beginner" \}/);
  assert.equal(personalMemory.command("Interpret Venus square Mars"), null);
  assert.throws(() => personalMemory.change({}, null, "a".repeat(501)), /500/);
  const auto = personalMemory.learn;
  const base = { preferredMode: "beginner" };
  for (const text of ["If I were a teacher, would I enjoy it?", "My friend is a chef.",
    "I'm not a teacher.", "I'm a Gemini.", "I work in finance but don't save this.",
    "She said I'm a teacher.", "I work in a bank.", "Interpret my Mars in Aries in house 4."]) {
    assert.equal(auto(base, text), base, text);
  }
  const shared = auto(base, "I'm married and have two children. I work as a teacher and I enjoy painting.");
  assert.deepEqual(shared.learned.map(x => x.key), ["relationship","family","career","interest"]);
  assert.equal(auto(shared, "I work as a teacher."), shared);
  const updated = auto(shared, "Actually, I'm a designer now.");
  assert.equal(updated.learned.length, 4);
  assert.equal(updated.learned.at(-1).text, "I'm a designer now");
  assert.equal(auto(updated, "I'm no longer a designer.").learned.length, 3);
  assert.equal(auto(base, "I've been working as a nurse for five years.").learned[0].topic, "work");
  const memory = auto(auto(base, "I work as a nurse. I have two kids. Most weekends you'll find me at the pottery studio."), "I'm married. I want to open a ceramics studio. My partner travels a lot for work.");
  const legacy = {memoryMode:"remember", memory};
  assert.equal(personalMemory.needsChoice(legacy), true);
  const reading = personalMemory.resetReading({...legacy,shareForReadings:true});
  assert.equal(reading.memory.learned.length,6);
  const query = "How does my current job fit my Midheaven? Use what you know about my occupation.";
  for (const p of [legacy,{...legacy,shareForReadings:false},{...reading,memoryMode:"session"}])
    assert.deepEqual(personalMemory.readingContext(p,query),[]);
  assert.deepEqual(personalMemory.readingContext(reading,query),["I work as a nurse"]);
  assert.equal(personalMemory.readingContext(reading,"What do you recall about my family and my creative plans, and how do those fit together in my chart?").length,5);
  assert.deepEqual(personalMemory.readingContext(reading,"Don't use memories about my work"),[]);
  const local = { role: "assistant", content: "Chart reading", localMemoryId: personalMemory.recall(updated, "What about my career?", []) };
  assert.match(personalMemory.display(local, updated), /designer/);
  assert.equal(personalMemory.display(local, shared), "Chart reading");
  assert.equal(personalMemory.recall(updated, "Tell me about work", [local]), undefined);
  assert.equal(personalMemory.recall(updated, "How does my career look?", [{content:"I'm a designer now."}]), undefined);
  const context = {
    getChartProfiles: read, setChartProfiles: profiles => {storage.data = JSON.stringify(profiles);},
    getActiveProfileId: () => active, personalMemory, getDefaultProfileMemory: () => ({}),
  };
  vm.runInNewContext(html.slice(html.indexOf("function saveActiveProfileConversation"),html.indexOf("function saveActiveProfileRoutingState")),context);
  active = "b";
  context.saveActiveProfileConversation([], "a", "I work as an illustrator.");
  const history = [{role:"user",content:"Tell me about my career."}, {role:"assistant",content:"A reading."}];
  context.saveActiveProfileConversation(history,"a",null,history[0].content);
  assert.match(personalMemory.display(read()[0].conversationHistory[1], read()[0].memory), /illustrator/);
  assert.equal(read()[1].memory.learned, undefined);
  const payload = history.map(({levelAfter,settingsAfter,localMemoryId,...turn}) => turn);
  assert.doesNotMatch(JSON.stringify(payload), /illustrator|localMemoryId/);
  assert.ok(html.includes("conversationHistory.map(({ levelAfter, settingsAfter, localMemoryId, ...turn }) => turn)"));
  // A profile must explicitly choose before chat or chart selections can send.
  assert.equal(personalMemory.needsChoice({ id: "new" }), true);
  assert.equal(personalMemory.needsChoice({ id: "legacy", memory: base }), true);
  const profile = {
    id: "session-user", memoryMode: "session", birthChartData: { test: true },
    conversationHistory: [{ role: "user", content: "private message" }],
    chartSummary: { overview: "private summary" },
    routingState: { takeaways: ["private idea"], recentCoverage: ["private focus"] },
    pendingFollowUps: ["private chip"],
    memory: { preferredMode: "advanced", notes: ["private note"], learned: [{ text:"private detail" }],
      priorTopicsSummary: "private topic", lifeThemesDiscussed: ["private theme"] },
  };
  const remembered = { ...profile, id: "remember-user", memoryMode: "remember", shareForReadings:false };
  const { saved, sessions } = personalMemory.splitProfiles([profile, remembered]);
  assert.equal(personalMemory.needsChoice(profile), false);
  assert.equal(personalMemory.needsChoice(remembered), false);
  assert.doesNotMatch(JSON.stringify(saved[0]), /private/);
  assert.deepEqual(saved[1], remembered);
  assert.equal(sessions.length, 1);
  const restored = personalMemory.restoreProfiles(saved, JSON.parse(JSON.stringify(sessions)));
  assert.deepEqual(restored, [profile, remembered]);
  const fresh = personalMemory.restoreProfiles(saved, []);
  assert.doesNotMatch(JSON.stringify(fresh[0]), /private/);
  assert.equal(fresh[0].memory.preferredMode, "advanced");
  assert.deepEqual(fresh[0].birthChartData, profile.birthChartData);
  assert.deepEqual(fresh[1], remembered);
  const cleared = personalMemory.resetReading(remembered);
  assert.equal(cleared.routingState, null);
  assert.equal(cleared.chartSummary, null);
  assert.deepEqual(cleared.pendingFollowUps, []);
  assert.deepEqual(cleared.conversationHistory, []);
  assert.deepEqual(cleared.memory.learned, remembered.memory.learned);
  assert.deepEqual(cleared.memory.notes, remembered.memory.notes);
  assert.equal(cleared.memory.priorTopicsSummary, undefined);
  assert.equal(cleared.memory.lifeThemesDiscussed, undefined);
  assert.doesNotMatch(JSON.stringify(personalMemory.resetReading(profile)), /private/);
};
