const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { chatBudget } = require("../chat_budget");

module.exports = async function () {
  const response = new EventEmitter();
  let pending;
  const client = { chat: { completions: { create(args, options) {
    pending = options;
    return args.stall ? new Promise(() => {}) : Promise.resolve({ choices: [{ finish_reason: "stop", message: { content: "ready" } }] });
  } } } };
  const { model, run } = chatBudget(client, response);
  const create = model.chat.completions.create;
  await assert.rejects(create({ stall: true }, { timeout: 15 }), { code: "CHAT_TIMEOUT" });
  assert.equal(pending.signal.aborted, true);
  assert.equal(pending.maxRetries, 0);
  assert.equal(response.listenerCount("close"), 0);
  assert.equal((await create({})).choices[0].message.content, "ready");
  const closed = create({ stall: true });
  response.emit("close");
  await assert.rejects(closed, { code: "CHAT_TIMEOUT" });
  assert.equal(pending.signal.aborted, true);
  await assert.rejects(run(() => { throw Error("provider failure"); }), /provider failure/);
  assert.equal(response.listenerCount("close"), 0);
  const expired = chatBudget(client, response, 0);
  await assert.rejects(expired.run(() => assert.fail("past deadline")), { code: "CHAT_TIMEOUT" });

  const complete = choice => chatBudget({ chat: { completions: {
    create: async () => ({ choices: [choice] }),
  } } }, response).model.chat.completions.create({});
  const call = { function_call: { name: "save_chart_summary", arguments: "{}" } };
  assert.ok(await complete({ finish_reason: "function_call", message: call }));
  await assert.rejects(complete({ finish_reason: "length", message: call }), { code: "INCOMPLETE_COMPLETION" });
  await assert.rejects(complete(null), { code: "INCOMPLETE_COMPLETION" });

  // Exercise the actual browser queue and fetch handler with controlled failures.
  const html = fs.readFileSync(path.join(__dirname, "../../frontend/index.html"), "utf8");
  const source = html.slice(html.indexOf("const botMessageQueue ="), html.indexOf("/** Duration matches"));
  const shown = [];
  const context = {
    setTimeout, clearTimeout, AbortController, apiUrl: p => p,
    location: { protocol: "http:" }, isWrongDevOrigin: () => false,
    console: { error() {} },
    addMessage: async text => {
      if (text === "broken") throw Error("render failed");
      shown.push(text);
    },
    fetch: async (_, { signal }) => ({
      ok: true, json: () => new Promise((_, reject) =>
        signal.addEventListener("abort", () => reject(signal.reason))),
    }),
  };
  vm.runInNewContext(source, context);
  const stalled = await context.requestReading({}, 15);
  assert.equal(stalled.response.ok, false);
  assert.equal(stalled.data.retryable, true);
  context.fetch = async () => ({ ok: true, json: async () => ({ response: " " }) });
  assert.equal((await context.requestReading({})).response.ok, false);
  context.fetch = async () => ({ ok: true, json: async () => ({ response: "ready" }) });
  assert.equal((await context.requestReading({})).data.response, "ready");
  await Promise.all(["broken", "next"].map(text => context.queueBotMessage(text)));
  assert.deepEqual(shown, ["next"]);

  // Run the immediate preferences handler with an existing advanced conversation.
  const profile = { id: "p", memory: { preferredMode: "advanced" },
    conversationHistory: [{ role: "assistant", content: "Previous reply" }],
    pendingFollowUps: ["Explain the orb"], routingState: { topic: "moon" } };
  const noop = () => {};
  const form = { value: "beginner", classList: { contains: () => form.value === "advanced" } };
  const notices = [];
  let generation = 1;
  const input = { value: "" };
  const prefs = {
    document: { getElementById: () => form, createElement: () => ({ setAttribute: noop }) },
    chatMessages: { querySelector: () => ({ textContent: "Welcome" }), appendChild: el => notices.push(el.textContent), querySelectorAll: () => [] },
    quickPreferences: {}, preferenceStatus: {}, levelSlider: form, syncPreferences: noop,
    savingPreferences: false, changingHouses: false, profileById: () => profile,
    getChartProfiles: () => [profile], setChartProfiles: noop, getActiveProfileId: () => "p",
    selectedAsteroidsFromForm: () => [], selectedAsteroidsFromProfile: () => [],
    formChartSystem: noop, profileChartSystem: noop, chartKeyForProfile: noop,
    currentProfileWriteGeneration: () => generation, invalidateProfileWrites: () => ++generation,
    ensureElementVisible: noop, cancelPendingChipReveal: noop, cancelOutgoingChatMotion: noop,
    hideSpinner: noop, syncChatDisclaimers: noop, messageInput: input, resizeMessageInput: noop,
    alert: assert.fail,
  };
  const start = html.indexOf("async function savePreferences()");
  vm.runInNewContext(html.slice(html.indexOf("const pendingReadings ="), html.indexOf("function renderConversation(")) +
    'pendingReadings.set("p", { generation: 1, message: "Continue" }); ' +
    html.slice(start, html.indexOf('\n      }', start) + 8), prefs);
  await prefs.savePreferences();
  assert.match(notices[0], /Beginner mode/);
  assert.equal(input.value, "Continue");
  assert.equal(profile.memory.preferredMode, "beginner");
  assert.equal(profile.pendingFollowUps.length, 0);
  assert.equal(profile.routingState.topic, "moon");
  assert.equal(profile.conversationHistory[0].content, "Previous reply");
  assert.equal(generation, 2);
  await prefs.savePreferences();
  assert.equal(notices.length, 1);
  form.value = "advanced";
  await prefs.savePreferences();
  assert.match(notices[1], /Advanced mode/);
  assert.equal(profile.memory.preferredMode, "advanced");

  profile.chartSystem = "modern";
  profile.birthChartData = { planets: {}, asteroids: {} };
  profile.chartSummary = { old: true };
  let system = "traditional", asteroids = [];
  Object.assign(prefs, {
    formChartSystem: () => system, profileChartSystem: p => p.chartSystem,
    selectedAsteroidsFromForm: () => asteroids,
    selectedAsteroidsFromProfile: p => p.selectedAsteroids || [],
    applyActiveChartDisplayChange: noop,
    fetchBirthChartForProfile: async () => ({ chartData: {
      asteroids: Object.fromEntries(asteroids.map(k => [k, { degree: 12, sign: "Aries" }])),
      selectedAsteroids: asteroids,
    } }),
  });
  await prefs.savePreferences();
  assert.match(notices.at(-1), /Switched to Traditional/);
  assert.equal(profile.chartSystem, "traditional");
  assert.equal(profile.chartSummary, null);
  assert.equal(profile.routingState, null);
  assert.equal(profile.conversationHistory[0].content, "Previous reply");
  system = "modern";
  asteroids = ["chiron", "juno"];
  await prefs.savePreferences();
  assert.match(notices.at(-1), /Switched to Modern.*Chiron, Juno/);
  assert.equal(profile.birthChartData.asteroids.chiron.sign, "Aries");
  asteroids = ["ceres", "juno"];
  await prefs.savePreferences();
  assert.match(notices.at(-1), /Added Ceres.*Removed Chiron/);
  assert.equal(profile.conversationHistory[0].settingsAfter, notices.at(-1));
  await prefs.savePreferences();
  assert.equal(notices.length, 5);
};
