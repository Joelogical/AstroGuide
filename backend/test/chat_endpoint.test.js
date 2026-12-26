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
    for (const [mode, status] of [["quota", 503], ["timeout", 504], ["suggestions", 200], ["ok", 200]]) {
      let calls = 0;
      let sent;
      payload.chartSystem = mode === "suggestions" ? "traditional" : "modern";
      payload.birthChart.asteroids = { chiron: { sign: "Aries", degree: 10, house: 4 },
        ceres: { sign: "Leo", degree: 123, house: 8 } };
      payload.birthChart.selectedAsteroids = ["chiron"];
      const level = mode === "suggestions" ? "beginner" : "advanced";
      payload.profileMemory = { preferredMode: level };
      const reply = "Your Moon speaks to emotional needs and how you connect with people.";
      client.chat.completions.create = async (args, options) => {
        calls++;
        if (calls === 1) sent = args.messages;
        if (mode === "quota") throw Object.assign(Error("private"), {
          status: 429, error: { code: "insufficient_quota" },
        });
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
      if (mode === "timeout") assert.equal(body.retryable, true);
      if (mode === "suggestions") assert.equal(calls, 2);
      if (status === 200) assert.equal(body.response, reply);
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
  } finally {
    server.close();
  }
}
if (require.main === module) exercise().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
