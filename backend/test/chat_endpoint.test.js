// Isolate the mock client and server startup from the rest of the suite.
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
module.exports = function () {
  execFileSync(process.execPath, [__filename], {
    cwd: __dirname + "/..", timeout: 45000,
    env: { ...process.env, OPENAI_API_KEY: "offline-test", CONTINUATION_PLANNING_MODE: "off",
      SEMANTIC_ROUTING_MODE: "off" },
  });
};

async function exercise() {
  const client = require("../openai_service");
  const budgets = require("../chat_budget");
  const realBudget = budgets.chatBudget;
  let budgetMs;
  budgets.chatBudget = (model, res) => realBudget({ chat: { completions: {
    async create(args, options) {
      if (args.messages[0].content.startsWith("Edit the draft")) {
        return { choices: [{ finish_reason: "stop", message: { content: "{}" } }] };
      }
      const result = await model.chat.completions.create(args, options);
      if (args.response_format?.json_schema?.name === "chart_reading_reply") {
        const message = result.choices[0].message;
        message.content = JSON.stringify({ takeaway: "Summary of " + message.content, reply: message.content,
          ...(args.response_format.json_schema.schema.properties.developedEvidenceIds ? { developedEvidenceIds: [] } : {}) });
      }
      return result;
    },
  } } }, res, budgetMs);
  const app = require("../server");
  const message = "How does my moon placement affect my relationships with other people?";
  const payload = {
    birthChart: require("./fixtures").timedChart(), message,
    conversationHistory: [
      { role: "user", content: message },
      { role: "assistant", content: "Your Moon speaks to emotional needs." },
      { role: "user", content: message },
    ],
  };
  const server = app.listen(0, "127.0.0.1");
  await require("node:events").once(server, "listening");
  try {
    for (const [mode, status] of [["quota", 503], ["timeout", 504], ["rate-limit", 503], ["offline", 503], ["suggestions", 200], ["ok", 200]]) {
      let calls = 0;
      let sent;
      const models = [];
      payload.chartSystem = mode === "suggestions" ? "traditional" : "modern";
      payload.birthChart.asteroids = { chiron: { sign: "Aries", degree: 10, house: 4 },
        ceres: { sign: "Leo", degree: 123, house: 8 } };
      payload.birthChart.selectedAsteroids = ["chiron"];
      const level = mode === "suggestions" ? "beginner" : "advanced";
      payload.profileMemory = { preferredMode: level };
      const reply = "Your Moon speaks to emotional needs and how you connect with people.";
      client.chat.completions.create = async (args, options) => {
        calls++;
        models.push(args.model);
        if (calls === 1) sent = args.messages;
        if (mode === "quota") throw Object.assign(Error("private"), {
          status: 429, error: { code: "insufficient_quota" },
        });
        if (mode === "rate-limit") throw Object.assign(Error("private"), { status: 429, code: "rate_limit_exceeded" });
        if (mode === "offline") throw Object.assign(Error("private"), { name: "APIConnectionError" });
        if (mode === "timeout") throw Object.assign(Error("private"), { code: "CHAT_TIMEOUT" });
        if (calls > 1 && mode === "suggestions") return new Promise(() => {});
        const content = calls === 1 ? reply : JSON.stringify({ suggestions: [] });
        return { choices: [{ finish_reason: "stop", message: { content } }] };
      };
      const res = await fetch("http://127.0.0.1:" + server.address().port + "/api/chat", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify(payload), signal: AbortSignal.timeout(8000),
      });
      const body = await res.json();
      assert.equal(res.status, status);
      assert.equal(models[0], "gpt-5.4");
      if (mode === "ok") assert.equal(models.at(-1), "gpt-5.4-mini");
      assert.ok(sent[0].content.includes("CURRENT CHART: " + payload.chartSystem));
      assert.equal(sent[0].content.includes("Chiron: Aries, house 4"), payload.chartSystem === "modern");
      assert.equal(sent[0].content.includes("Ceres: Leo"), false);
      assert.ok(sent[0].content.includes("CURRENT READING LEVEL: " +
        (level === "advanced" ? "Advanced" : "Beginner")));
      assert.ok(sent.some(turn => turn.role === "assistant" &&
        turn.content === payload.conversationHistory[1].content));
      if (mode === "suggestions") {
        payload.conversationHistory.push({ role: "assistant", content: body.response },
          { role: "user", content: message });
        payload.routingState = body.routingState;
      }
      assert(!JSON.stringify(body).includes("private"));
      if (mode === "quota") assert.equal(body.retryable, false);
      if (["timeout", "rate-limit", "offline"].includes(mode)) {
        assert.equal(body.retryable, true);
        assert.equal(body.code, "reading_temporarily_unavailable");
      }
      if (mode === "suggestions") assert.equal(calls, 2);
      if (status === 200) assert.equal(body.response, reply);
    }
    // Run real HTTP requests with the real deadline logic and a controlled provider.
    const url = "http://127.0.0.1:" + server.address().port + "/api/chat";
    function send(input, signal = AbortSignal.timeout(4000)) {
      return fetch(url, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify(input), signal,
      });
    }
    const answer = (content, finish_reason = "stop") => ({
      choices: [{ finish_reason, message: { content } }],
    });
    const repeat = { ...payload, routingState: null };
    let stalledSignal;
    budgetMs = 250;
    client.chat.completions.create = (_, options) => {
      stalledSignal = options.signal;
      return new Promise(() => {});
    };
    const timeout = await send(repeat);
    assert.equal(timeout.status, 504);
    assert.equal((await timeout.json()).retryable, true);
    assert.equal(stalledSignal.aborted, true);
    budgetMs = 5000;

    // While profile A waits, let B finish. Disconnect A and retry it.
    function deferred() {
      let resolve;
      const promise = new Promise(done => { resolve = done; });
      return { promise, resolve };
    }
    const first = deferred();
    const cancelled = deferred();
    const other = { ...repeat, conversationHistory: [
      { role: "user", content: "Second profile context" },
      { role: "assistant", content: "Second profile response" },
      { role: "user", content: message },
    ] };
    let attempts = 0;
    client.chat.completions.create = (args, options) => {
      const history = args.messages.filter(m => m.role === "assistant").map(m => m.content);
      if (history.includes("Second profile response")) {
        assert.ok(!history.includes("Your Moon speaks to emotional needs."));
        return answer("Second profile reading.");
      }
      if (history.includes("Your Moon speaks to emotional needs.")) {
        assert.ok(!history.includes("Second profile response"));
        if (++attempts === 1) {
          options.signal.addEventListener("abort", () => cancelled.resolve(), { once: true });
          first.resolve();
          return new Promise(() => {});
        }
        return answer("First profile recovered.");
      }
      return answer('{"suggestions":[]}');
    };
    const abort = new AbortController();
    const disconnected = send(repeat, abort.signal);
    await first.promise;
    assert.equal((await (await send(other)).json()).response, "Second profile reading.");
    abort.abort();
    await assert.rejects(disconnected, { name: "AbortError" });
    const cancelDeadline = setTimeout(() => cancelled.resolve("late"), 1500);
    assert.equal(await cancelled.promise, undefined, "client disconnect should cancel before backend deadline");
    clearTimeout(cancelDeadline);
    assert.equal((await (await send(repeat)).json()).response, "First profile recovered.");

    for (const reason of ["length", "content_filter"]) {
      client.chat.completions.create = async () => answer("Incomplete sentence about", reason);
      const partial = await send(repeat);
      const failure = await partial.json();
      assert.equal(partial.status, 503, "Incomplete completion: " + reason);
      assert.equal(failure.response, undefined);
      assert.equal(failure.routingState, undefined);
      assert.equal(failure.retryable, true);
    }
    const { aspectThread } = require("../aspect_thread");
    const chart = require("./fixtures").timedChart();
    chart.aspects.push({ planet1: "venus", planet2: "mars", aspect: "trine", orb: 1 });
    const user = content => ({ role: "user", content });
    const history = [user("Sun square Mars"), user("Mars square Moon")];
    const focus = "Venus trine Mars";
    assert.equal(aspectThread(focus, [user("Mars trine Venus")], chart), null);
    assert.equal(aspectThread(focus, [...history, user("My career")], chart), null);
    assert.equal(aspectThread(focus, [user("Sun opposition Moon")], chart), null);
    assert.equal(aspectThread(focus, history, require("./fixtures").timedChart()), null);
    async function select(text, expected) {
      const calls = [];
      client.chat.completions.create = async args => {
        calls.push(args.messages);
        return { choices: [{ finish_reason: "stop", message: { content: "Mars shapes how you take action." } }] };
      };
      const res = await fetch("http://127.0.0.1:" + server.address().port + "/api/chat", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ birthChart: chart, message: text, conversationHistory: [...history, user(text)] }),
      });
      const result = await res.json();
      assert.equal(res.status, 200);
      assert.equal(calls.length, 1);
      assert.ok(calls[0][0].content.includes(expected), expected);
      assert.equal(result.followUpSuggestions.length, 2);
      return result.followUpSuggestions;
    }
    const [connect, deepen] = await select(focus, "Sun square Mars, Mars square Moon, Venus trine Mars. Shared point: Mars.");
    assert.equal(connect, "Curious how Venus trine Mars ties into the other aspects we discussed?");
    assert.equal(deepen, "Want to delve deeper into how Venus trine Mars shapes the way you express attraction?");
    history.push(user(focus));
    await select(connect, "Synthesize all these contacts");
    await select(deepen, "Deepen only Venus trine Mars");
    // Replay the browser's ten-message window through the real chat endpoint.
    let routingState = null, recent = [], index = 0;
    async function ask(text) {
      const calls = [];
      client.chat.completions.create = async args => {
        calls.push(args.messages);
        return answer(calls.length === 1 ? "Synthetic chart observation number " + (++index) + "." : '{"suggestions":[]}');
      };
      const conversationHistory = [...recent, user(text)];
      const res = await send({ birthChart: chart, message: text, conversationHistory, routingState });
      assert.equal(res.status, 200, text);
      const result = await res.json();
      routingState = result.routingState;
      recent = [...conversationHistory, { role: "assistant", content: result.response }].slice(-10);
      return { prompt: calls[0][0].content, chips: result.followUpSuggestions };
    }
    const mars = "Interpret my Mars in Aries in house 4.";
    await ask(mars);
    const original = routingState.coverage;
    await ask("Interpret house 4 with Aries on the cusp.");
    await ask("Sun square Mars");
    for (let i = 0; i < 6; i++) {
      await ask("Tell me more");
      assert.equal(routingState.aspect.planet2, "mars");
    }
    const bridge = await ask("Moon square Mars");
    assert.match(bridge.prompt, /Shared point: Mars/);
    const joined = await ask(bridge.chips[0]);
    assert.ok(joined.prompt.includes("Synthesize all these contacts"), "lost the earlier aspect on chip click");
    assert.ok(joined.prompt.includes("Sun square Mars, Moon square Mars"));
    assert.ok((await ask(joined.chips[0])).prompt.includes("Deepen only Moon square Mars"));
    const revisit = await ask(mars);
    assert.ok(revisit.prompt.includes("Dimensions already assigned for this subject: " + original.covered.join(", ")));
    assert.equal(routingState.coverage.subjectKey, "planet:mars");
    assert.equal(routingState.takeaways.length, 12);
  } finally {
    server.close();
  }
}
if (require.main === module) exercise().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
