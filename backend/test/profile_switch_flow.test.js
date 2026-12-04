const assert = require("assert");
const fs = require("fs");
const path = require("path");
const {
  inFlightWriteTarget,
  profileSwitchShouldApply,
  chatTurnStillVisible,
  deliverChatTurn,
} = require("../../frontend/profile_lifecycle");

function delay(ms) {
  return new Promise(function (resolve) {
    setTimeout(resolve, ms);
  });
}

function deferred() {
  let resolve;
  const promise = new Promise(function (done) {
    resolve = done;
  });
  return { promise: promise, resolve: resolve };
}

function profile(id, extra) {
  return Object.assign(
    {
      id: id,
      name: id,
      chartId: "chart-" + id,
      chartKey: "key-" + id,
      chartSystem: "modern",
      conversationHistory: [],
      pendingFollowUps: [],
      routingState: null,
      memory: { preferredMode: "beginner" },
      generation: 1,
    },
    extra || {},
  );
}

function createSession() {
  const session = {
    activeId: null,
    epoch: 0,
    profiles: {},
    dom: emptyDom(),
  };
  session.target = function (profileId, request) {
    const current = session.profiles[profileId];
    const req = request || {};
    return inFlightWriteTarget({
      profileId: profileId,
      profileExists: !!current,
      generation: req.generation,
      currentGeneration: current ? current.generation : 0,
      activeProfileId: session.activeId,
      requestChartKey: req.chartKey || "",
      profileChartKey: current ? current.chartKey : "",
    });
  };
  session.view = function (request) {
    return {
      activeProfileId: session.activeId,
      requestProfileId: request.profileId,
      currentGeneration: session.profiles[request.profileId]
        ? session.profiles[request.profileId].generation
        : 0,
      generation: request.generation,
      epoch: session.epoch,
      epochAtSend: request.epochAtSend,
    };
  };
  return session;
}

function emptyDom() {
  return {
    profileId: null,
    name: "",
    messages: [],
    chips: [],
    chartId: null,
    placeholder: true,
    chartSystem: null,
    memoryMode: null,
    spinner: false,
  };
}

function applySwitch(session, profileId) {
  if (!profileSwitchShouldApply(session.activeId, profileId)) return false;
  const next = session.profiles[profileId];
  if (!next) return false;
  session.activeId = profileId;
  session.epoch += 1;
  session.dom = {
    profileId: profileId,
    name: next.name,
    messages: next.conversationHistory.map(function (msg) {
      return msg.content;
    }),
    chips: next.pendingFollowUps.slice(),
    chartId: next.chartId,
    placeholder: !next.chartId,
    chartSystem: next.chartSystem,
    memoryMode: next.memory.preferredMode,
    spinner: false,
  };
  return true;
}

function addAndSwitch(session, next, preassignActive) {
  session.profiles[next.id] = next;
  if (preassignActive) session.activeId = next.id;
  return applySwitch(session, next.id);
}

function invalidate(session, profileId, chartKey) {
  const current = session.profiles[profileId];
  if (!current) return;
  current.generation += 1;
  current.conversationHistory = [];
  current.pendingFollowUps = [];
  current.routingState = null;
  if (chartKey) current.chartKey = chartKey;
  if (session.activeId === profileId) {
    session.epoch += 1;
    session.dom.messages = [];
    session.dom.chips = [];
    session.dom.spinner = false;
  }
}

async function finishTurn(session, request, response, hooks) {
  const target = session.target(request.profileId, request);
  if (!target.write) return { saved: false, delivery: { chips: "dropped" } };
  const origin = session.profiles[request.profileId];
  origin.conversationHistory = response.history.slice();
  origin.routingState = response.routingState;
  if (response.memory) {
    origin.memory = Object.assign({}, origin.memory, response.memory);
  }
  let chipReveal = null;
  const delivery = await deliverChatTurn({
    pause: hooks && hooks.pause,
    readTarget: function () {
      return session.target(request.profileId, request);
    },
    view: function () {
      return session.view(request);
    },
    revealText: async function () {
      if (hooks && hooks.beforeReveal) await hooks.beforeReveal();
      if (!chatTurnStillVisible(session.view(request))) return;
      if (session.activeId === request.profileId) {
        session.dom.messages.push(response.reply);
      }
      if (hooks && hooks.duringReveal) await hooks.duringReveal();
    },
    storeChips: function () {
      if (!session.profiles[request.profileId]) return;
      session.profiles[request.profileId].pendingFollowUps =
        response.chips.slice();
    },
    hasChips: response.chips.length > 0,
    scheduleChipReveal: function (done) {
      chipReveal = done;
      if (hooks && hooks.revealChipsNow) done();
    },
    showChips: function () {
      if (!chatTurnStillVisible(session.view(request))) return;
      if (session.activeId !== request.profileId) return;
      session.dom.chips = response.chips.slice();
    },
    showStored: function () {
      if (session.activeId !== request.profileId) return;
      applySwitch(session, request.profileId);
    },
  });
  return { saved: true, delivery: delivery, chipReveal: chipReveal };
}

async function test() {
  const page = fs.readFileSync(
    path.join(__dirname, "../../frontend/index.html"),
    "utf8",
  );
  const addedAt = page.indexOf("profiles.push(newProfile)");
  assert.ok(addedAt > 0);
  const addSlice = page.slice(addedAt, addedAt + 700);
  assert.equal(addSlice.includes("setActiveProfileId(newProfile.id)"), false);
  assert.ok(
    addSlice.includes(
      "profileSwitchShouldApply(getActiveProfileId(), newProfile.id)",
    ),
  );
  const switchAt = page.indexOf("function switchToProfile");
  const switchSlice = page.slice(switchAt, switchAt + 400);
  assert.ok(
    switchSlice.includes(
      "profileSwitchShouldApply(getActiveProfileId(), profileId)",
    ),
  );
  assert.equal(switchSlice.includes("current.id === profileId"), false);
  const deleteAt = page.indexOf("function deleteProfile");
  const deleteSlice = page.slice(deleteAt, deleteAt + 1100);
  assert.ok(deleteSlice.includes("invalidateProfileWrites(profileId)"));
  assert.equal(deleteSlice.includes("setActiveProfileId(profiles[0].id)"), false);
  assert.ok(page.includes("deliverChatTurn("));
  assert.ok(
    page.includes("queueBotMessage(text, false, false, requestStillOnScreen)"),
  );
  const storeAt = page.indexOf("storeChips: function");
  const storeSlice = page.slice(storeAt, storeAt + 280);
  assert.ok(storeSlice.includes("requestProfileId"));
  assert.equal(storeSlice.includes("getActiveProfileId()"), false);

  assert.equal(profileSwitchShouldApply(null, "profile-b"), true);
  assert.equal(profileSwitchShouldApply("", "profile-b"), true);
  assert.equal(profileSwitchShouldApply("profile-a", "profile-b"), true);
  assert.equal(profileSwitchShouldApply("profile-b", "profile-b"), false);

  const first = createSession();
  const created = profile("profile-b", { name: "ZZ Synth Bea" });
  assert.equal(addAndSwitch(first, created, false), true);
  assert.equal(first.activeId, "profile-b");
  assert.equal(first.dom.name, "ZZ Synth Bea");
  assert.equal(first.dom.chartId, "chart-profile-b");
  assert.equal(first.dom.placeholder, false);
  assert.deepEqual(first.dom.messages, []);
  assert.deepEqual(first.dom.chips, []);
  assert.equal(first.dom.memoryMode, "beginner");
  const fallbackId = first.activeId || Object.keys(first.profiles)[0];
  assert.equal(profileSwitchShouldApply(fallbackId, "profile-b"), false);
  assert.equal(profileSwitchShouldApply(null, "profile-b"), true);

  const existing = createSession();
  const profileA = profile("profile-a", {
    name: "ZZ Synth Ada",
    chartSystem: "traditional",
    memory: { preferredMode: "advanced" },
    conversationHistory: [{ role: "user", content: "Ada question" }],
    pendingFollowUps: ["Ada follow-up"],
  });
  existing.profiles[profileA.id] = profileA;
  applySwitch(existing, "profile-a");
  const adaEpoch = existing.epoch;
  assert.equal(addAndSwitch(existing, profile("profile-b", { name: "ZZ Synth Bea" }), true), false);
  assert.equal(existing.activeId, "profile-b");
  assert.equal(existing.dom.name, "ZZ Synth Ada");
  assert.deepEqual(existing.dom.messages, ["Ada question"]);
  assert.deepEqual(existing.dom.chips, ["Ada follow-up"]);
  assert.equal(existing.dom.chartId, "chart-profile-a");
  assert.equal(existing.epoch, adaEpoch);

  const switched = createSession();
  switched.profiles[profileA.id] = profile("profile-a", {
    name: "ZZ Synth Ada",
    chartSystem: "traditional",
    memory: { preferredMode: "advanced" },
    conversationHistory: [{ role: "user", content: "Ada question" }],
    pendingFollowUps: ["Ada follow-up"],
  });
  applySwitch(switched, "profile-a");
  assert.equal(addAndSwitch(switched, profile("profile-b", { name: "ZZ Synth Bea", memory: { preferredMode: "beginner" } }), false), true);
  assert.equal(switched.dom.name, "ZZ Synth Bea");
  assert.equal(switched.dom.chartId, "chart-profile-b");
  assert.equal(switched.dom.placeholder, false);
  assert.deepEqual(switched.dom.messages, []);
  assert.deepEqual(switched.dom.chips, []);
  assert.equal(switched.dom.chartSystem, "modern");
  assert.equal(switched.dom.memoryMode, "beginner");
  assert.deepEqual(switched.profiles["profile-a"].conversationHistory, [
    { role: "user", content: "Ada question" },
  ]);
  assert.equal(applySwitch(switched, "profile-b"), false);
  assert.equal(applySwitch(switched, "profile-a"), true);
  assert.equal(switched.dom.name, "ZZ Synth Ada");
  assert.deepEqual(switched.dom.messages, ["Ada question"]);
  assert.deepEqual(switched.dom.chips, ["Ada follow-up"]);
  assert.equal(switched.dom.chartSystem, "traditional");
  assert.equal(switched.dom.memoryMode, "advanced");

  const pending = createSession();
  pending.profiles["profile-a"] = profile("profile-a", { name: "ZZ Synth Ada" });
  pending.profiles["profile-b"] = profile("profile-b", {
    name: "ZZ Synth Bea",
    conversationHistory: [{ role: "user", content: "Bea question" }],
  });
  applySwitch(pending, "profile-b");
  const request = {
    profileId: "profile-b",
    generation: pending.profiles["profile-b"].generation,
    chartKey: pending.profiles["profile-b"].chartKey,
    epochAtSend: pending.epoch,
  };
  const reply = {
    reply: "Bea reply",
    chips: ["Bea next"],
    history: [
      { role: "user", content: "Bea question" },
      { role: "assistant", content: "Bea reply" },
    ],
    routingState: { subject: "Bea question", intent: "THEME" },
    memory: { preferredMode: "beginner", priorTopicsSummary: "bea" },
  };
  const pauseGate = deferred();
  const pendingResult = finishTurn(pending, request, reply, {
    pause: function () {
      return pauseGate.promise;
    },
  });
  applySwitch(pending, "profile-a");
  pauseGate.resolve();
  const pendingDone = await pendingResult;
  assert.equal(pendingDone.saved, true);
  assert.equal(pending.dom.name, "ZZ Synth Ada");
  assert.deepEqual(pending.dom.messages, []);
  assert.deepEqual(pending.dom.chips, []);
  assert.equal(pending.profiles["profile-b"].routingState.subject, "Bea question");
  assert.equal(pending.profiles["profile-b"].memory.priorTopicsSummary, "bea");
  assert.deepEqual(
    pending.profiles["profile-b"].conversationHistory.map(function (msg) {
      return msg.content;
    }),
    ["Bea question", "Bea reply"],
  );
  assert.deepEqual(pending.profiles["profile-b"].pendingFollowUps, ["Bea next"]);
  assert.equal(pendingDone.delivery.chips, "stored");
  pendingDone.chipReveal && pendingDone.chipReveal();
  assert.deepEqual(pending.dom.chips, []);
  assert.equal(applySwitch(pending, "profile-b"), true);
  assert.deepEqual(pending.dom.messages, ["Bea question", "Bea reply"]);
  assert.deepEqual(pending.dom.chips, ["Bea next"]);

  const animating = createSession();
  animating.profiles["profile-a"] = profile("profile-a", { name: "ZZ Synth Ada" });
  animating.profiles["profile-b"] = profile("profile-b", { name: "ZZ Synth Bea" });
  applySwitch(animating, "profile-b");
  const animRequest = {
    profileId: "profile-b",
    generation: 1,
    chartKey: "key-profile-b",
    epochAtSend: animating.epoch,
  };
  const animEntered = deferred();
  const animGate = deferred();
  const animResult = finishTurn(animating, animRequest, reply, {
    beforeReveal: function () {
      return delay(20);
    },
    duringReveal: function () {
      animEntered.resolve(animating.dom.messages.indexOf("Bea reply") !== -1);
      return animGate.promise;
    },
  });
  assert.equal(await animEntered.promise, true);
  applySwitch(animating, "profile-a");
  animGate.resolve();
  const animDone = await animResult;
  assert.equal(animDone.delivery.chips, "stored");
  assert.equal(animating.dom.profileId, "profile-a");
  assert.equal(animating.dom.messages.indexOf("Bea reply"), -1);
  assert.deepEqual(animating.dom.chips, []);
  assert.deepEqual(animating.profiles["profile-b"].pendingFollowUps, ["Bea next"]);
  animDone.chipReveal && animDone.chipReveal();
  assert.deepEqual(animating.dom.chips, []);

  const chips = createSession();
  chips.profiles["profile-a"] = profile("profile-a", { name: "ZZ Synth Ada" });
  chips.profiles["profile-b"] = profile("profile-b", { name: "ZZ Synth Bea" });
  applySwitch(chips, "profile-b");
  const chipRequest = {
    profileId: "profile-b",
    generation: 1,
    chartKey: "key-profile-b",
    epochAtSend: chips.epoch,
  };
  const chipDone = await finishTurn(chips, chipRequest, reply, {});
  assert.equal(chipDone.delivery.chips, "scheduled");
  assert.deepEqual(chips.dom.messages, ["Bea reply"]);
  assert.equal(typeof chipDone.chipReveal, "function");
  applySwitch(chips, "profile-a");
  chipDone.chipReveal();
  assert.equal(chips.dom.profileId, "profile-a");
  assert.deepEqual(chips.dom.chips, []);
  assert.equal(chips.dom.messages.indexOf("Bea reply"), -1);
  assert.equal(applySwitch(chips, "profile-b"), true);
  assert.deepEqual(chips.dom.messages, ["Bea question", "Bea reply"]);
  assert.deepEqual(chips.dom.chips, ["Bea next"]);

  async function invalidated(kind) {
    const session = createSession();
    session.profiles["profile-a"] = profile("profile-a", { name: "ZZ Synth Ada" });
    session.profiles["profile-b"] = profile("profile-b", {
      name: "ZZ Synth Bea",
      conversationHistory: [{ role: "user", content: "Bea question" }],
    });
    applySwitch(session, "profile-b");
    const live = {
      profileId: "profile-b",
      generation: session.profiles["profile-b"].generation,
      chartKey: session.profiles["profile-b"].chartKey,
      epochAtSend: session.epoch,
    };
    const gate = deferred();
    const running = finishTurn(session, live, reply, {
      pause: function () {
        return gate.promise;
      },
    });
    if (kind === "clear" || kind === "edit") {
      invalidate(
        session,
        "profile-b",
        kind === "edit" ? "key-edited" : undefined,
      );
    } else {
      invalidate(session, "profile-b");
      delete session.profiles["profile-b"];
      applySwitch(session, "profile-a");
    }
    gate.resolve();
    const done = await running;
    assert.equal(done.delivery.chips, "dropped");
    assert.equal(session.dom.messages.indexOf("Bea reply"), -1);
    assert.deepEqual(session.dom.chips, []);
    if (kind === "delete") {
      assert.equal(session.dom.profileId, "profile-a");
      assert.equal(session.profiles["profile-b"], undefined);
      assert.deepEqual(session.profiles["profile-a"].pendingFollowUps, []);
    } else {
      assert.deepEqual(session.profiles["profile-b"].conversationHistory, []);
      assert.deepEqual(session.profiles["profile-b"].pendingFollowUps, []);
      assert.equal(session.profiles["profile-b"].routingState, null);
    }
  }
  await invalidated("clear");
  await invalidated("edit");
  await invalidated("delete");

  const queued = createSession();
  queued.profiles["profile-a"] = profile("profile-a");
  queued.profiles["profile-b"] = profile("profile-b");
  applySwitch(queued, "profile-b");
  const queuedRequest = {
    profileId: "profile-b",
    generation: 1,
    chartKey: "key-profile-b",
    epochAtSend: queued.epoch,
  };
  const queuedGate = deferred();
  const queuedRun = finishTurn(queued, queuedRequest, reply, {
    beforeReveal: function () {
      return queuedGate.promise;
    },
  });
  applySwitch(queued, "profile-a");
  queuedGate.resolve();
  await queuedRun;
  assert.equal(queued.dom.messages.indexOf("Bea reply"), -1);
  assert.deepEqual(queued.profiles["profile-b"].pendingFollowUps, ["Bea next"]);
  assert.deepEqual(queued.profiles["profile-a"].pendingFollowUps, []);
}

module.exports = test;
